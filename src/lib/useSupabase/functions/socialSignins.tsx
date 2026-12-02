import { supabase } from '..';

export const signInWithGoogle = async (redirectTo?: string) => {
	await supabase.auth.signInWithOAuth({
		provider: 'google',

		options: {
			redirectTo: redirectTo ? `https://${window.location.host}${redirectTo}` : '/',
		},
	});
};
