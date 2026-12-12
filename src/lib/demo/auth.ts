// /auth/v1 for the demo account. The session never expires and is never refreshed against a server.
import type { DemoDB } from './db';
import type { DemoResponse } from './postgrest';

export const DEMO_AUTH_STORAGE_KEY = 'giftamizer-demo-auth';
const TEN_YEARS = 10 * 365 * 24 * 60 * 60;

const base64Url = (value: object) => btoa(JSON.stringify(value)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_');

export function demoUser(db: DemoDB) {
	const profile = db.table('profiles').find((p) => p.user_id === db.userId);
	const createdAt = new Date(db.record.createdAt).toISOString();
	return {
		id: db.userId,
		aud: 'authenticated',
		role: 'authenticated',
		email: profile?.email ?? '',
		app_metadata: { provider: 'demo', providers: ['demo'] },
		user_metadata: { first_name: profile?.first_name ?? '', last_name: profile?.last_name ?? '' },
		identities: [],
		is_anonymous: false,
		created_at: createdAt,
		updated_at: createdAt,
	};
}

export function demoSession(db: DemoDB) {
	const expiresAt = Math.floor(Date.now() / 1000) + TEN_YEARS;
	// Shaped like a JWT for code that reads the claims; nothing ever checks a signature
	const accessToken = `${base64Url({ alg: 'none', typ: 'JWT' })}.${base64Url({ sub: db.userId, role: 'authenticated', aud: 'authenticated', exp: expiresAt })}.demo`;
	return {
		access_token: accessToken,
		token_type: 'bearer',
		expires_in: TEN_YEARS,
		expires_at: expiresAt,
		refresh_token: 'demo',
		user: demoUser(db),
	};
}

export function handleAuth(db: DemoDB, method: string, route: string): DemoResponse {
	if (route === 'user' && method === 'GET') return { status: 200, body: demoUser(db) };
	if (route === 'logout') return { status: 204 };
	if (route === 'token') return { status: 200, body: demoSession(db) };
	return { status: 403, body: { code: 403, error_code: 'demo', msg: 'Create an account to change sign-in details.' } };
}
