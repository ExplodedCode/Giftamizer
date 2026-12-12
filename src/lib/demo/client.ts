// The demo's Supabase client: a real supabase-js client whose fetch is answered in the browser.
// supabase-js still builds every request, so the app's hooks run unchanged against the demo data.
import { createClient, SupabaseClient } from '@supabase/supabase-js';

import type { DemoDB } from './db';
import { markDemoClient, setDemoImageResolver } from './flag';
import { DemoContext } from './mutations';
import { DemoResponse, handlePostgrest } from './postgrest';
import { handleStorage, demoImageUrl } from './storage';
import { handleFunction } from './functions';
import { DEMO_AUTH_STORAGE_KEY, demoSession, handleAuth } from './auth';

/** Never resolves: every request is answered by the router below. */
export const DEMO_URL = 'https://demo.giftamizer.invalid';

function toResponse(result: DemoResponse): Response {
	const noBody = result.status === 204 || result.body === undefined;
	return new Response(noBody ? null : JSON.stringify(result.body), {
		status: result.status,
		headers: { 'Content-Type': 'application/json', ...result.headers },
	});
}

function parseBody(body: BodyInit | null | undefined): unknown {
	if (typeof body !== 'string') return body ?? undefined;
	try {
		return JSON.parse(body);
	} catch {
		return body;
	}
}

function createRouter(db: DemoDB): typeof fetch {
	const ctx: DemoContext = { db, userId: db.userId };

	return async (input, init) => {
		const request = input instanceof Request ? input : undefined;
		const url = new URL(request ? request.url : String(input));
		const method = (init?.method ?? request?.method ?? 'GET').toUpperCase();
		const headers = new Headers(init?.headers ?? request?.headers);
		const body = parseBody(init?.body ?? (request && method !== 'GET' ? await request.text() : undefined));
		const path = url.pathname;

		try {
			if (path.startsWith('/rest/v1/')) return toResponse(handlePostgrest(ctx, method, decodeURIComponent(path.slice('/rest/v1/'.length)), url.searchParams, headers, body));
			if (path.startsWith('/storage/v1/')) return toResponse(await handleStorage(db, method, path.slice('/storage/v1/'.length), body));
			if (path.startsWith('/functions/v1/')) return await handleFunction(path.slice('/functions/v1/'.length), body);
			if (path.startsWith('/auth/v1/')) return toResponse(handleAuth(db, method, path.slice('/auth/v1/'.length)));
		} catch (error) {
			console.error('[demo]', error);
			return toResponse({ status: 500, body: { message: error instanceof Error ? error.message : String(error) } });
		}
		return toResponse({ status: 404, body: { message: 'Not available in the demo' } });
	};
}

/** In-memory auth storage, holding the demo session from the start. */
function memoryStorage(initial: Record<string, string>) {
	const values = new Map(Object.entries(initial));
	return {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => void values.set(key, value),
		removeItem: (key: string) => void values.delete(key),
	};
}

export function createDemoClient(db: DemoDB): SupabaseClient {
	const client = createClient(DEMO_URL, 'demo', {
		global: { fetch: createRouter(db) },
		auth: {
			storage: memoryStorage({ [DEMO_AUTH_STORAGE_KEY]: JSON.stringify(demoSession(db)) }),
			storageKey: DEMO_AUTH_STORAGE_KEY,
			persistSession: true,
			autoRefreshToken: false,
			detectSessionInUrl: false,
		},
	});
	markDemoClient(client);
	setDemoImageResolver((bucket, path) => demoImageUrl(db, bucket, path));
	return client;
}
