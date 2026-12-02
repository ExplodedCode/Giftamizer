import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { App as CapacitorApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { CapacitorShareTarget } from '@capgo/capacitor-share-target';
import { SystemBars, SystemBarsStyle } from '@capacitor/core';
import { useQueryClient } from '@tanstack/react-query';

import { enqueueSnackbar } from '../lib/snackbar';
import { ExtractURLFromText, supabase } from '../lib/useSupabase';
import { useTheme } from './theme/ThemeProvider';
import { APP_HOST, NATIVE_REDIRECT, isNative } from '../lib/platform';

// After this long in the background the realtime sockets and in-flight state are not worth trusting.
const LONG_AWAY_MS = 5 * 60 * 1000;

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

		const handles: Promise<{ remove: () => Promise<void> }>[] = [];
		let wentAway = 0;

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
					if (link.host === APP_HOST) latest.current.navigate(`${link.pathname}${link.search}${link.hash}`);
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

	// The status bar sits over the app's own header, so its icons follow the app theme, not the phone's.
	React.useEffect(() => {
		if (!isNative) return;
		SystemBars.setStyle({ style: resolvedTheme === 'dark' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
	}, [resolvedTheme]);

	return null;
}
