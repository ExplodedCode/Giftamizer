import { createClient } from '@supabase/supabase-js';
import { Database } from './database.types';
import { isNative } from '../platform';

// Matches localhost and private-network (LAN) addresses.
const LOCAL_HOST = /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+)$/;

const getSupabaseUrl = () => {
	const configured = import.meta.env.REACT_APP_SUPABASE_URL || (isNative ? '' : 'https://api.giftamizer.com');
	// A native build with no backend configured must fail loudly, not quietly talk to production.
	if (!configured) throw new Error('REACT_APP_SUPABASE_URL is not set for this app build');

	// In dev, reach a local backend on whatever host the page was loaded from, so
	// the app works from both http://localhost:3001 and http://<lan-ip>:3001.
	if (!import.meta.env.PROD) {
		const url = new URL(configured);
		if (LOCAL_HOST.test(url.hostname) && LOCAL_HOST.test(window.location.hostname)) {
			url.hostname = window.location.hostname;
			return url.origin;
		}
	}

	return configured;
};
export let SUPABASE_URL = getSupabaseUrl();

let SUPABASE_ANON_KEY = import.meta.env.REACT_APP_SUPABASE_ANON_KEY ?? '';

export const supabase = createClient<Database>(SUPABASE_URL, SUPABASE_ANON_KEY);
