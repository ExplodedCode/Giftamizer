// A small IndexedDB store for demo sessions. IndexedDB (not sessionStorage) because the demo
// keeps uploaded pictures as Blobs, and a demo the visitor chose to keep has to outlive the tab:
// the sign-up confirmation link can open in a new one.
import type { DemoRecord } from './db';

const DB_NAME = 'giftamizer-demo';
const SESSIONS = 'sessions';
// Just the timestamps, so purging doesn't have to read every saved picture
const META = 'meta';

/** A demo nobody kept is dropped a day after it was last used. */
const DEMO_MAX_AGE = 24 * 60 * 60 * 1000;
/** A demo kept for a new account waits a week. */
export const PENDING_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

type DemoMeta = { id: string; updatedAt: number; pendingAt?: number };

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
	dbPromise ??= new Promise((resolve, reject) => {
		const request = window.indexedDB.open(DB_NAME, 1);
		request.onupgradeneeded = () => {
			request.result.createObjectStore(SESSIONS);
			request.result.createObjectStore(META);
		};
		request.onsuccess = () => resolve(request.result);
		request.onerror = () => reject(request.error);
	});
	// a failed open (private mode in some browsers) can be retried later
	dbPromise.catch(() => (dbPromise = null));
	return dbPromise;
}

async function run<T>(mode: IDBTransactionMode, work: (sessions: IDBObjectStore, meta: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
	const db = await openDb();
	return new Promise((resolve, reject) => {
		const transaction = db.transaction([SESSIONS, META], mode);
		const request = work(transaction.objectStore(SESSIONS), transaction.objectStore(META));
		transaction.oncomplete = () => resolve(request ? request.result : undefined);
		transaction.onerror = () => reject(transaction.error);
		transaction.onabort = () => reject(transaction.error);
	});
}

export const loadRecord = (id: string) => run<DemoRecord>('readonly', (sessions) => sessions.get(id));

export const saveRecord = (record: DemoRecord) =>
	run('readwrite', (sessions, meta) => {
		meta.put({ id: record.id, updatedAt: record.updatedAt, pendingAt: record.pendingImport?.at } satisfies DemoMeta, record.id);
		return sessions.put(record, record.id);
	});

export const deleteRecord = (id: string) =>
	run('readwrite', (sessions, meta) => {
		meta.delete(id);
		return sessions.delete(id);
	});

/** Drops demos nobody will come back to. `keep` are ids still in use (this tab's demo, a pending import). */
export async function purgeStaleRecords(keep: (string | null)[]) {
	try {
		const metas = (await run<DemoMeta[]>('readonly', (_sessions, meta) => meta.getAll())) ?? [];
		const now = Date.now();
		for (const meta of metas) {
			if (keep.includes(meta.id)) continue;
			const stale = meta.pendingAt ? now - meta.pendingAt > PENDING_MAX_AGE : now - meta.updatedAt > DEMO_MAX_AGE;
			if (stale) await deleteRecord(meta.id);
		}
	} catch (error) {
		console.warn('[demo] could not tidy saved demos', error);
	}
}
