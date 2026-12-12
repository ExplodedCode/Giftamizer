// /functions/v1: the demo sends no emails and has no account to export or delete. The one call
// that reaches the real backend is url-metadata, which only reads a store page and saves nothing.
import { SUPABASE_URL } from '../useSupabase/api';
import { enqueueSnackbar } from '../snackbar';

const ANON_KEY = import.meta.env.REACT_APP_SUPABASE_ANON_KEY ?? '';

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let toldNoEmails = false;

export async function handleFunction(name: string, body: unknown): Promise<Response> {
	if (name === 'url-metadata') {
		return fetch(`${SUPABASE_URL}/functions/v1/url-metadata`, {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` },
			body: typeof body === 'string' ? body : JSON.stringify(body ?? {}),
		});
	}

	if (name === 'invite/internal' || name === 'invite/external' || name === 'invite/secret-santa') {
		if (!toldNoEmails) {
			toldNoEmails = true;
			enqueueSnackbar('This is a demo, so no emails are sent.', { variant: 'info', key: 'demo-no-emails' });
		}
		return json(200, { demo: true });
	}

	return json(403, { error: 'Create an account to use this.' });
}
