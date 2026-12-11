import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { App as CapacitorApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { CapacitorUpdater } from '@capgo/capacitor-updater';
import { CapacitorShareTarget } from '@capgo/capacitor-share-target';
import { SystemBars, SystemBarsStyle } from '@capacitor/core';
import { useQueryClient } from '@tanstack/react-query';
import { X } from 'lucide-react';

import { Button } from './ui/button';
import { closeSnackbar, enqueueSnackbar } from '../lib/snackbar';
import { ExtractURLFromText, supabase } from '../lib/useSupabase';
import { useTheme } from './theme/ThemeProvider';
import { APP_HOST, NATIVE_REDIRECT, isNative, platform } from '../lib/platform';

// After this long in the background the realtime sockets and in-flight state are not worth trusting.
const LONG_AWAY_MS = 5 * 60 * 1000;

// The screen someone was on when they tapped Restart for an update, so the new build reopens it.
const UPDATE_RETURN_PATH = 'giftamizer.updateReturnPath';
const UPDATE_SNACKBAR = 'app-update-ready';

/** Switch to the downloaded web build now, coming back to the same screen. */
async function restartIntoUpdate() {
	localStorage.setItem(UPDATE_RETURN_PATH, `${window.location.pathname}${window.location.search}`);
	try {
		// applies the bundle the updater queued as next; the page is replaced and this never returns
		await CapacitorUpdater.reload();
	} catch (error) {
		localStorage.removeItem(UPDATE_RETURN_PATH);
		console.error('update reload', error);
		enqueueSnackbar('The update could not be installed now. It will be ready the next time you open Giftamizer.', { variant: 'error' });
	}
}

/**
 * Everything the iOS/Android app needs from the operating system that a website does not:
 * links that open the app, the Android back button, and waking up after the phone slept.
 * Renders nothing, and does nothing on the web.
 */
export default function NativeBridge({ onLongResume }: { onLongResume: () => void }) {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { resolvedTheme } = useTheme();

	// Handlers read the latest callbacks without re-registering native listeners.
	const latest = React.useRef({ navigate, queryClient, onLongResume });
	latest.current = { navigate, queryClient, onLongResume };

	React.useEffect(() => {
		if (!isNative) return;

		// Tell the updater this web build started fine. If a freshly downloaded build never gets here
		// (it crashed on launch), the plugin rolls back to the previous one by itself.
		CapacitorUpdater.notifyAppReady().catch((error) => console.error('notifyAppReady', error));

		const handles: Promise<{ remove: () => Promise<void> }>[] = [];
		let wentAway = 0;

		// This build was started from the update prompt: go back to the screen the person left.
		const returnTo = localStorage.getItem(UPDATE_RETURN_PATH);
		if (returnTo) {
			localStorage.removeItem(UPDATE_RETURN_PATH);
			if (returnTo.startsWith('/') && returnTo !== '/') latest.current.navigate(returnTo, { replace: true });
		}

		// Over-the-air updates: the updater checks each time the app opens and downloads a newer web build
		// in the background. Once it is ready, offer to restart into it now. Ignored, it still installs the
		// next time the app goes to the background, so the next open runs it (docs/mobile.md).
		let offered = false;
		const offerUpdate = () => {
			if (offered) return;
			offered = true;
			enqueueSnackbar('A new version of Giftamizer is ready.', {
				key: UPDATE_SNACKBAR,
				persist: true,
				action: (key) => (
					<React.Fragment>
						<Button
							variant='secondary'
							size='sm'
							onClick={() => {
								closeSnackbar(key);
								restartIntoUpdate();
							}}
						>
							Restart
						</Button>
						<button type='button' aria-label='close' className='cursor-pointer rounded-md p-1 opacity-70 hover:opacity-100' onClick={() => closeSnackbar(key)}>
							<X className='size-4' />
						</button>
					</React.Fragment>
				),
			});
		};
		handles.push(
			CapacitorUpdater.addListener('updaterEvent', (event) => {
				if (event.type === 'updateAvailable') offerUpdate();
			})
		);
		// a download that finished before this listener was attached is already queued as the next build.
		// With nothing queued iOS answers {} and Android null; never offer the built-in or a broken bundle.
		Promise.all([CapacitorUpdater.getNextBundle(), CapacitorUpdater.current()])
			.then(([next, { bundle }]) => {
				const ready = !!next?.id && !['builtin', 'unknown'].includes(next.id) && (next.status === 'pending' || next.status === 'success');
				if (ready && next.id !== bundle.id) offerUpdate();
			})
			.catch((error) => console.error('getNextBundle', error));

		// A link opened the app: either sign-in coming back from the system browser, or a
		// https://giftamizer.com/... universal/app link (invites, password reset).
		handles.push(
			CapacitorApp.addListener('appUrlOpen', async ({ url }) => {
				try {
					if (url.startsWith(NATIVE_REDIRECT)) {
						const params = new URL(url).searchParams;
						const failure = params.get('error_description') ?? params.get('error');
						const code = params.get('code');

						if (failure) enqueueSnackbar(failure, { variant: 'error' });
						else if (code) {
							const { error } = await supabase.auth.exchangeCodeForSession(code);
							if (error) enqueueSnackbar(error.message, { variant: 'error' });
						}
						await Browser.close().catch(() => {});
						return;
					}

					const link = new URL(url);
					if (link.host !== APP_HOST) return;
					const target = `${link.pathname}${link.search}${link.hash}`;
					// already there: the link that started the app is opened before the first render (index.tsx)
					if (target === `${window.location.pathname}${window.location.search}${window.location.hash}`) return;
					latest.current.navigate(target);
				} catch (error) {
					console.error('appUrlOpen', error);
				}
			})
		);

		// A link was shared to Giftamizer from another app: open the new-item dialog with it filled in.
		// Signed-out people are sent through sign-in first and come back to this same address.
		handles.push(
			CapacitorShareTarget.addListener('shareReceived', ({ title, texts }) => {
				const url = ExtractURLFromText([...(texts ?? []), title ?? ''].join(' ')).find((u) => u.startsWith('http'));
				if (!url) {
					enqueueSnackbar('Share a link to Giftamizer to add it as a gift idea.', { variant: 'info' });
					return;
				}
				const params = new URLSearchParams({ shareUrl: url });
				if (title) params.set('shareTitle', title);
				latest.current.navigate(`/items?${params.toString()}#create-item`);
			})
		);

		// Android back button: go back inside the app, leave it from the first screen.
		handles.push(
			CapacitorApp.addListener('backButton', ({ canGoBack }) => {
				if (canGoBack) window.history.back();
				else CapacitorApp.exitApp();
			})
		);

		// Timers pause in the background. Restart token refresh, refetch what is on screen, and
		// after a long absence remount the app so every realtime subscription is created again.
		handles.push(
			CapacitorApp.addListener('appStateChange', ({ isActive }) => {
				if (!isActive) {
					wentAway = Date.now();
					supabase.auth.stopAutoRefresh();
					return;
				}
				supabase.auth.startAutoRefresh();
				latest.current.queryClient.invalidateQueries();
				if (wentAway && Date.now() - wentAway > LONG_AWAY_MS) latest.current.onLongResume();
				wentAway = 0;
			})
		);

		return () => {
			handles.forEach((h) => h.then((l) => l.remove()));
		};
	}, []);

	// Push notifications: register this phone's FCM token for whoever is signed in, and open the right
	// screen when a notification is tapped. Without Firebase set up, registration just fails quietly.
	// Loaded on demand so the website never downloads the Firebase SDK.
	React.useEffect(() => {
		if (!isNative) return;

		let cancelled = false;
		let cleanup = () => {};

		(async () => {
			const { FirebaseMessaging } = await import('@capacitor-firebase/messaging');
			if (cancelled) return;

			let token: string | null = null;

			const save = async () => {
				if (!token) return;
				const { data } = await supabase.auth.getSession();
				if (!data.session) return;
				// register_device_token (0023) moves the token to whoever is signed in now
				const { error } = await (supabase as any).rpc('register_device_token', { _token: token, _platform: platform });
				if (error) console.error('register_device_token', error);
			};

			const register = async () => {
				try {
					let { receive } = await FirebaseMessaging.checkPermissions();
					if (receive === 'prompt') ({ receive } = await FirebaseMessaging.requestPermissions());
					if (receive !== 'granted') return;
					token = (await FirebaseMessaging.getToken()).token;
					await save();
				} catch (error) {
					console.error('push setup', error);
				}
			};

			const handles = [
				// FCM rotates tokens now and then
				FirebaseMessaging.addListener('tokenReceived', ({ token: next }) => {
					token = next;
					save();
				}),
				// Tapped notification: same destinations as the in-app notification list (Notifications.tsx).
				FirebaseMessaging.addListener('notificationActionPerformed', ({ notification }) => {
					const action = String((notification.data as { action?: string } | undefined)?.action ?? '');
					if (action.startsWith('openGroup_')) latest.current.navigate('/groups/' + action.split('_')[1]);
					else if (action === 'openDataExport') latest.current.navigate('/account#privacy');
					else if (action === 'openFeed') latest.current.navigate('/feed');
				}),
			];

			const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
				if (event === 'SIGNED_IN' && session) {
					if (token) save();
					else register();
				}
				if (event === 'SIGNED_OUT' && token) {
					// stop pushing the last person's notifications to this phone
					token = null;
					FirebaseMessaging.deleteToken().catch(() => {});
				}
			});
			supabase.auth.getSession().then(({ data }) => {
				if (data.session) register();
			});

			cleanup = () => {
				sub.subscription.unsubscribe();
				handles.forEach((h) => h.then((l) => l.remove()));
			};
			if (cancelled) cleanup();
		})();

		return () => {
			cancelled = true;
			cleanup();
		};
	}, []);

	// The status bar sits over the app's own header, so its icons follow the app theme, not the phone's.
	React.useEffect(() => {
		if (!isNative) return;
		SystemBars.setStyle({ style: resolvedTheme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
	}, [resolvedTheme]);

	return null;
}
