// Read-only access to a Giftamizer Supabase project with the service role
// key: PostgREST for the public tables and the GoTrue admin API for auth users.
//
// No npm dependencies (Node 18+ fetch), same headers as
// Giftamizer-Supabase/scripts/migrate-item-images.mjs. The service role
// bypasses row-level security, which is what makes whole-database totals
// possible - and why the key must never be logged or written anywhere.

const PAGE_SIZE = 1000; // matches PGRST_DB_MAX_ROWS in the backend's .env.example
const AUTH_PAGE_SIZE = 500;

/** An error with a message meant for the person running the script. */
export class ReportError extends Error {}

export class HttpError extends ReportError {
	constructor(status, path, detail) {
		super(`HTTP ${status} from ${path}${detail ? `: ${detail}` : ''}`);
		this.status = status;
	}
}

/** Normalises what was typed at the URL prompt into an API base URL. */
export function normalizeUrl(input) {
	let text = String(input ?? '').trim();
	if (!text) throw new ReportError('No Supabase URL entered.');
	if (!/^https?:\/\//i.test(text)) text = `https://${text}`;
	let url;
	try {
		url = new URL(text);
	} catch {
		throw new ReportError(`"${input}" is not a valid URL.`);
	}
	// Accept a pasted REST/Auth endpoint and reduce it to the gateway root.
	const base = url.pathname.replace(/\/(rest|auth|storage)\/v1(\/.*)?$/, '').replace(/\/+$/, '');
	return `${url.origin}${base}`;
}

/**
 * Throws unless the key can read the whole database. A JWT is decoded (not
 * verified - the server does that) to catch the common mistake of pasting the
 * anon key, which row-level security would quietly turn into a wrong report.
 */
export function checkServiceKey(key) {
	if (!key) throw new ReportError('No service key entered.');
	if (key.startsWith('sb_secret_')) return;
	if (key.startsWith('sb_publishable_')) throw new ReportError('That is a publishable (anon) key. Use the service role / secret key.');

	const parts = key.split('.');
	let payload = null;
	if (parts.length === 3) {
		try {
			payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
		} catch {
			payload = null;
		}
	}
	if (!payload) throw new ReportError("That doesn't look like a Supabase key (expected a JWT or an sb_secret_ key).");
	if (payload.role !== 'service_role') {
		throw new ReportError(
			`That key's role is "${payload.role ?? 'unknown'}", not "service_role". Row-level security would hide most rows, so the report would be wrong. Use SERVICE_ROLE_KEY from the backend's .env.`
		);
	}
	if (typeof payload.exp === 'number' && payload.exp * 1000 < Date.now()) throw new ReportError('That service key has expired.');
}

function errorDetail(text) {
	try {
		const body = JSON.parse(text);
		return body.message || body.msg || body.error_description || body.error || text;
	} catch {
		return text.slice(0, 300);
	}
}

export function createClient(baseUrl, key) {
	const host = new URL(baseUrl).host;
	const authHeaders = { apikey: key, Authorization: `Bearer ${key}` };

	async function request(path, extraHeaders = {}) {
		let res;
		try {
			res = await fetch(`${baseUrl}${path}`, { headers: { ...authHeaders, Accept: 'application/json', ...extraHeaders } });
		} catch (err) {
			throw new ReportError(`Could not reach ${host} (${err.cause?.code ?? err.message}). Check the URL and that the server is up.`);
		}
		if (!res.ok) {
			const route = path.split('?')[0];
			throw new HttpError(res.status, route, errorDetail(await res.text()));
		}
		return res;
	}

	/** Fails fast, with a readable reason, before the real reads start. */
	async function checkConnection() {
		try {
			await request('/rest/v1/profiles?select=user_id&limit=1');
		} catch (err) {
			if (!(err instanceof HttpError)) throw err;
			if (err.status === 401 || err.status === 403) throw new ReportError(`${host} rejected the key (HTTP ${err.status}). Use the service role key for this project.`);
			if (err.status === 404) throw new ReportError(`No Giftamizer REST API at ${baseUrl} (HTTP 404). Use the API gateway URL, e.g. https://gift-api.trowbridge.tech.`);
			throw err;
		}
	}

	/**
	 * Every row of a table, in pages. The first page asks for an exact count, so
	 * paging is driven by the real total rather than by guessing the server's
	 * row cap from a short page.
	 */
	async function selectAll(table, { select, order, filters = {} }) {
		const rows = [];
		let total = null;
		for (;;) {
			const params = new URLSearchParams({ select, order, ...filters, offset: String(rows.length), limit: String(PAGE_SIZE) });
			const res = await request(`/rest/v1/${table}?${params}`, total === null ? { Prefer: 'count=exact' } : {});
			if (total === null) {
				const counted = Number((res.headers.get('content-range') ?? '').split('/')[1]);
				total = Number.isFinite(counted) ? counted : Infinity;
			}
			const page = await res.json();
			rows.push(...page);
			if (page.length === 0 || rows.length >= total || (total === Infinity && page.length < PAGE_SIZE)) break;
		}
		return rows;
	}

	/**
	 * Auth users, reduced to the fields the report uses. Tokens, identities and
	 * metadata are dropped as soon as each page arrives.
	 */
	async function listAuthUsers() {
		const users = [];
		for (let page = 1; ; page++) {
			const res = await request(`/auth/v1/admin/users?page=${page}&per_page=${AUTH_PAGE_SIZE}`);
			const body = await res.json();
			const list = Array.isArray(body) ? body : (body.users ?? []);
			for (const u of list) {
				users.push({
					id: u.id,
					created_at: u.created_at ?? null,
					last_sign_in_at: u.last_sign_in_at ?? null,
					confirmed: Boolean(u.email_confirmed_at || u.confirmed_at || u.phone_confirmed_at),
					provider: u.app_metadata?.provider ?? (Array.isArray(u.app_metadata?.providers) ? u.app_metadata.providers[0] : null) ?? null,
				});
			}
			const total = Number(res.headers.get('x-total-count'));
			if (list.length === 0 || (Number.isFinite(total) && total > 0 ? users.length >= total : list.length < AUTH_PAGE_SIZE)) break;
		}
		return users;
	}

	return { host, checkConnection, selectAll, listAuthUsers };
}
