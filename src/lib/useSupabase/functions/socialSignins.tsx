import { Browser } from '@capacitor/browser';
import { SocialLogin } from '@capgo/capacitor-social-login';
import type { SupabaseClient } from '@supabase/supabase-js';

import { supabase } from '..';
import { NATIVE_REDIRECT, isNative, platform } from '../../platform';

// Public identifiers (not secrets). The web client ID is the one GoTrue uses.
const GOOGLE_WEB_CLIENT_ID = import.meta.env.REACT_APP_GOOGLE_WEB_CLIENT_ID ?? '219912566294-33apmu8ciuc5mcvsn3khr66l4klhs97v.apps.googleusercontent.com';
const GOOGLE_IOS_CLIENT_ID = import.meta.env.REACT_APP_GOOGLE_IOS_CLIENT_ID as string | undefined;

// The native Google/Apple dialogs need OAuth clients registered in Google Cloud for the app's
// package name + signing key (Android) and bundle ID (iOS). Until those exist, the app falls back
// to signing in through the system browser, which needs no extra setup.
const NATIVE_GOOGLE_ENABLED = import.meta.env.REACT_APP_GOOGLE_NATIVE === 'true';

/** Sign in with Apple is offered on iOS only. */
export const canUseApple = isNative && platform === 'ios';

const isCancel = (error: unknown) => /cancel|dismiss|user.?abort|1001|12501/i.test(String((error as any)?.message ?? error));

const sha256Hex = async (value: string) => {
	const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
	return Array.from(new Uint8Array(digest))
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
};

/** A random nonce: the provider gets its hash, Supabase gets the original to check against the token. */
const newNonce = async () => {
	const raw = Array.from(crypto.getRandomValues(new Uint8Array(16)))
		.map((b) => b.toString(16).padStart(2, '0'))
		.join('');
	return { raw, hashed: await sha256Hex(raw) };
};

let socialLoginReady: Promise<void> | undefined;
const initSocialLogin = () => {
	socialLoginReady ??= SocialLogin.initialize({
		google: { webClientId: GOOGLE_WEB_CLIENT_ID, iOSClientId: GOOGLE_IOS_CLIENT_ID, mode: 'online' },
		// Android has no native Apple sign-in, and the plugin rejects an empty apple block there
		// useProperTokenExchange makes Apple's one-time authorization code come back with the sign-in, so
		// it can be kept for revoking the Apple token when the account is deleted (see linkAppleAccount)
		...(platform === 'ios' ? { apple: { useProperTokenExchange: true } } : {}),
	});
	return socialLoginReady;
};

export const signInWithGoogle = async (redirectTo?: string) => {
	if (!isNative) {
		// Website and installed PWA: unchanged.
		await supabase.auth.signInWithOAuth({
			provider: 'google',

			options: {
				redirectTo: redirectTo ? `https://${window.location.host}${redirectTo}` : '/',
			},
		});
		return;
	}

	if (NATIVE_GOOGLE_ENABLED && (platform === 'android' || GOOGLE_IOS_CLIENT_ID)) {
		try {
			await initSocialLogin();
			const nonce = await newNonce();
			const { result } = await SocialLogin.login({ provider: 'google', options: { nonce: nonce.hashed } });
			if (result.responseType !== 'online' || !result.idToken) throw new Error('Google did not return an ID token');

			const { error } = await supabase.auth.signInWithIdToken({ provider: 'google', token: result.idToken, nonce: nonce.raw });
			if (error) throw error;
		} catch (error) {
			if (!isCancel(error)) throw error;
		}
		return;
	}

	// System browser, then back into the app through NATIVE_REDIRECT (finished in NativeBridge).
	const { data, error } = await supabase.auth.signInWithOAuth({
		provider: 'google',
		options: { redirectTo: NATIVE_REDIRECT, skipBrowserRedirect: true },
	});
	if (error) throw error;
	await Browser.open({ url: data.url });
};

/**
 * Apple requires the app to revoke a person's Apple token when they delete their account. The backend
 * trades this one-time code for a token it can revoke later. Best effort: signing in must not fail over it.
 */
const linkAppleAccount = async (code: string | undefined) => {
	if (!code) return;
	try {
		const { error } = await supabase.functions.invoke('apple-link', { body: { action: 'link', code } });
		if (error) console.error('Could not link the Apple token', error);
	} catch (error) {
		console.error('Could not link the Apple token', error);
	}
};

export const signInWithApple = async () => {
	try {
		await initSocialLogin();
		const nonce = await newNonce();
		const { result } = await SocialLogin.login({ provider: 'apple', options: { scopes: ['email', 'name'], nonce: nonce.hashed } });
		if (!result.idToken) throw new Error('Apple did not return an identity token');

		const { data, error } = await supabase.auth.signInWithIdToken({ provider: 'apple', token: result.idToken, nonce: nonce.raw });
		if (error) throw error;

		await linkAppleAccount(result.authorizationCode);

		// Apple only sends the name the first time someone authorizes the app, and the identity token
		// does not carry it, so save it now or the profile stays blank.
		const given = result.profile?.givenName;
		const family = result.profile?.familyName;
		if (data.user && (given || family)) {
			// database.types.ts predates first_name/last_name on profiles, so use the untyped client
			await (supabase as unknown as SupabaseClient)
				.from('profiles')
				.update({ first_name: given ?? '', last_name: family ?? '' })
				.eq('user_id', data.user.id)
				.or('first_name.is.null,first_name.eq.');
		}
	} catch (error) {
		if (!isCancel(error)) throw error;
	}
};
