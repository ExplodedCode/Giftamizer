import { SupabaseClient } from '@supabase/supabase-js';

import { ItemImage } from './types';
import { isDemoClient, resolveDemoImage } from '../demo/flag';

// Buckets are private - RLS on storage.objects decides who can actually get a
// signed URL for a given file (see Giftamizer-Supabase's
// 0011-private-storage-policies.sql). A signed URL is just a normal URL for
// its lifetime, so it drops straight into an <img src> like the old public
// URLs did.
//
// Signed URLs are cached on the client (see "Signed URL cache" below), so an
// image keeps the same URL across refetches and reloads: no new token per
// load, and the browser's own HTTP cache can serve the bytes. A URL is signed
// for two hours and only reused while it has at least an hour left, so every
// URL handed out is still good for an hour - as long as a fresh one used to be.
const SIGNED_URL_EXPIRY_SECONDS = 2 * 60 * 60;
const MIN_REMAINING_MS = 60 * 60 * 1000;

/**
 * Identifies the content behind a storage path: a list/profile `avatar_token`,
 * a group `image_token`, or an item's `updated_at`. When it changes, the next
 * lookup signs a new URL (a new URL also skips the browser's cached bytes), so
 * an edited image never shows stale. Leave it out when the caller can't know
 * it: any cached URL that's still valid is then reused.
 */
export type ImageVersion = string | number | null | undefined;
export type SignedUrlRequest = string | { path: string; version?: ImageVersion };

/** Signed URL for one path - see getSignedUrls. */
export async function getSignedUrl(client: SupabaseClient, bucket: string, path: string, version?: ImageVersion): Promise<string | undefined> {
	const urls = await getSignedUrls(client, bucket, [{ path, version }]);
	return urls[path];
}

/**
 * Signed URLs for a batch of paths in one bucket, keyed by path (undefined when
 * a file can't be signed). Cached URLs are reused; only the rest are signed, in
 * a single request.
 */
export async function getSignedUrls(client: SupabaseClient, bucket: string, requests: SignedUrlRequest[]): Promise<Record<string, string | undefined>> {
	if (requests.length === 0) return {};

	// path -> the version asked for (a path asked for twice keeps the last one)
	const wanted = new Map<string, string | undefined>();
	requests.forEach((r) => (typeof r === 'string' ? wanted.set(r, undefined) : wanted.set(r.path, versionKey(r.version))));

	// Demo pictures live in the browser (lib/demo): nothing to sign or cache
	if (isDemoClient(client)) return Object.fromEntries([...wanted.keys()].map((path) => [path, resolveDemoImage(bucket, path)]));

	const owner = await cacheOwner(client);
	const cached = owner ? readEntries(owner) : {};
	const now = Date.now();

	const urls: Record<string, string | undefined> = {};
	const toSign: string[] = [];
	wanted.forEach((version, path) => {
		const entry = cached[cacheKey(bucket, path)];
		if (entry && isUsable(entry, version, now)) urls[path] = entry.url;
		else toSign.push(path);
	});
	if (toSign.length === 0) return urls;

	const signedAt = Date.now();
	const { data, error } = await client.storage.from(bucket).createSignedUrls(toSign, SIGNED_URL_EXPIRY_SECONDS);
	if (error) return urls;

	const fresh: Record<string, CacheEntry> = {};
	data.forEach((entry) => {
		if (!entry.path) return;
		const url = entry.error ? undefined : entry.signedUrl ?? undefined;
		urls[entry.path] = url;
		if (url) fresh[cacheKey(bucket, entry.path)] = { url, exp: signedAt + SIGNED_URL_EXPIRY_SECONDS * 1000, v: wanted.get(entry.path) };
	});
	if (owner && Object.keys(fresh).length > 0) updateEntries(owner, (entries) => Object.assign(entries, fresh));

	return urls;
}

//#region Expired URL recovery
//
// A signed URL only works until its token's `exp`. The app keeps loaded data on
// the device for offline use (see index.tsx), and a tab can stay open for hours,
// so a URL can be handed to an <img> long after it was signed. These helpers read
// the expiry straight from the URL and sign a fresh one (see useRefreshingSrc).

const SIGNED_URL_PATH = /\/object\/sign\/([^/]+)\/(.+)$/;
const EXPIRY_SKEW_MS = 30 * 1000;

type SignedUrlParts = { bucket: string; path: string; exp: number | null };

/** The bucket, file path and expiry a signed storage URL points at; null for anything else (data: URLs, local assets, other hosts' images). */
export function parseSignedUrl(url: string): SignedUrlParts | null {
	try {
		const parsed = new URL(url, window.location.origin);
		const match = SIGNED_URL_PATH.exec(parsed.pathname);
		const token = parsed.searchParams.get('token');
		if (!match || !token) return null;

		let exp: number | null = null;
		try {
			const payload = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')));
			if (typeof payload.exp === 'number') exp = payload.exp * 1000;
		} catch {
			// unreadable token: treat the expiry as unknown and rely on the load error instead
		}
		return { bucket: match[1], path: decodeURIComponent(match[2]), exp };
	} catch {
		return null;
	}
}

/** True when the URL is a signed storage URL whose token has run out (or is about to). */
export function isExpiredSignedUrl(url: string): boolean {
	const parts = parseSignedUrl(url);
	return !!parts && parts.exp !== null && parts.exp - Date.now() < EXPIRY_SKEW_MS;
}

const resigning = new Map<string, Promise<string | undefined>>();

/** Signs a new URL for the file an old signed URL pointed at. Shared between images asking at the same moment. */
export function resignUrl(client: SupabaseClient, url: string): Promise<string | undefined> {
	const parts = parseSignedUrl(url);
	if (!parts) return Promise.resolve(undefined);

	const key = cacheKey(parts.bucket, parts.path);
	let pending = resigning.get(key);
	if (!pending) {
		// the cached entry may be the very URL that just failed, so it must not be handed back
		invalidateSignedUrls(parts.bucket, [parts.path]);
		pending = getSignedUrl(client, parts.bucket, parts.path).finally(() => resigning.delete(key));
		resigning.set(key, pending);
	}
	return pending;
}

//#endregion

// Items live in the 'items' bucket at "{itemId}/{itemImagesId}" - these two
// helpers collect every such path across a batch of items (for one shared
// getSignedUrls call, versioned by the item's updated_at) and then resolve a
// single item's images[] back out of that map, ordered by position.
type ItemImageRow = { id: string; position: number };
type ItemWithImages = { id: string; updated_at?: string | null; item_images?: ItemImageRow[] | null };

export function collectItemImageRequests(items: ItemWithImages[]): SignedUrlRequest[] {
	return items.flatMap((item) => (item.item_images ?? []).map((img) => ({ path: `${item.id}/${img.id}`, version: item.updated_at })));
}

export function resolveItemImages(item: ItemWithImages, signedUrls: Record<string, string | undefined>): ItemImage[] {
	return (item.item_images ?? [])
		.slice()
		.sort((a, b) => a.position - b.position)
		.map((img) => ({ id: img.id, position: img.position, url: signedUrls[`${item.id}/${img.id}`] }));
}

//#region Signed URL cache
//
// Keyed by bucket + path, each entry remembering the version it was signed
// for. Versions catch changes made anywhere (another device, another member);
// mutations also drop their own entries straight away (invalidateSignedUrls).
// Kept in localStorage so it survives reloads and is shared between tabs,
// scoped to the signed-in user and wiped on sign-out (clearSignedUrlCache).
// Falls back to memory when storage is blocked or full.

type CacheEntry = { url: string; exp: number; v?: string };
type CacheState = { owner: string; entries: Record<string, CacheEntry> };

const CACHE_STORAGE_KEY = 'giftamizer.signed-urls';
const MAX_CACHE_ENTRIES = 1000;

let memoryOnly = false;
let memoryState: CacheState | null = null;

/**
 * Drops the cached URLs for these paths in a bucket, and anything stored under
 * them (`invalidateSignedUrls('items', [itemId])` drops every image of that
 * item). Call after uploading over, or removing, a file.
 */
export function invalidateSignedUrls(bucket: string, paths: string[]) {
	const state = readState();
	if (!state || paths.length === 0) return;

	const prefixes = paths.map((path) => cacheKey(bucket, path));
	let changed = false;
	Object.keys(state.entries).forEach((key) => {
		if (prefixes.some((prefix) => key === prefix || key.startsWith(`${prefix}/`))) {
			delete state.entries[key];
			changed = true;
		}
	});
	if (changed) writeState(state);
}

/** Forgets every cached URL. Called on sign-out. */
export function clearSignedUrlCache() {
	memoryState = null;
	try {
		window.localStorage.removeItem(CACHE_STORAGE_KEY);
	} catch {
		// storage is blocked - nothing was persisted
	}
}

const cacheKey = (bucket: string, path: string) => `${bucket}/${path}`;
const versionKey = (version: ImageVersion) => (version === undefined ? undefined : String(version));
const isUsable = (entry: CacheEntry, version: string | undefined, now: number) => entry.exp - now >= MIN_REMAINING_MS && (version === undefined || entry.v === version);

/** The signed-in user's id; the cache is skipped without one. */
async function cacheOwner(client: SupabaseClient): Promise<string | null> {
	try {
		const { data } = await client.auth.getSession();
		return data.session?.user.id ?? null;
	} catch {
		return null;
	}
}

function readEntries(owner: string): Record<string, CacheEntry> {
	const state = readState();
	return state?.owner === owner ? state.entries : {};
}

/** Re-reads the stored cache before changing it, so concurrent batches (and other tabs) don't overwrite each other. */
function updateEntries(owner: string, mutate: (entries: Record<string, CacheEntry>) => void) {
	const state = readState();
	// a different user's entries are dropped, never mixed in
	const entries = state?.owner === owner ? state.entries : {};
	mutate(entries);
	writeState({ owner, entries: prune(entries) });
}

/** Drops entries too close to expiry to hand out, then caps the size (keeping the longest-lived). */
function prune(entries: Record<string, CacheEntry>): Record<string, CacheEntry> {
	const now = Date.now();
	let kept = Object.entries(entries).filter(([, entry]) => entry.exp - now >= MIN_REMAINING_MS);
	if (kept.length > MAX_CACHE_ENTRIES) kept = kept.sort(([, a], [, b]) => b.exp - a.exp).slice(0, MAX_CACHE_ENTRIES);
	return Object.fromEntries(kept);
}

function readState(): CacheState | null {
	if (!memoryOnly) {
		try {
			const raw = window.localStorage.getItem(CACHE_STORAGE_KEY);
			return raw ? parseState(raw) : null;
		} catch {
			memoryOnly = true;
		}
	}
	return memoryState;
}

function writeState(state: CacheState) {
	memoryState = state;
	if (memoryOnly) return;
	try {
		window.localStorage.setItem(CACHE_STORAGE_KEY, JSON.stringify(state));
	} catch {
		// blocked or full: keep it in memory from now on, and don't leave an outdated copy behind
		memoryOnly = true;
		try {
			window.localStorage.removeItem(CACHE_STORAGE_KEY);
		} catch {
			// nothing more to do
		}
	}
}

function parseState(raw: string): CacheState | null {
	try {
		const parsed = JSON.parse(raw);
		return parsed && typeof parsed.owner === 'string' && parsed.entries && typeof parsed.entries === 'object' ? parsed : null;
	} catch {
		return null;
	}
}

//#endregion
