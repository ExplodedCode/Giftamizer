import ReactDOM from 'react-dom/client';

import '@fontsource-variable/inter';
import './index.css';

// Google Analytics
import ReactGA from 'react-ga4';

import { Toaster } from 'sonner';
import { MutationCache, QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { Preferences } from '@capacitor/preferences';
import { supabase, SUPABASE_URL, SupabaseContextProvider } from './lib/useSupabase';
import { OfflineError, isOnline, startConnectivityMonitor, subscribeOnline } from './lib/connectivity';
import { enqueueSnackbar } from './lib/snackbar';
import { App as CapacitorApp } from '@capacitor/app';
import { APP_HOST, isNative } from './lib/platform';
import { ThemeProvider, useTheme } from './components/theme/ThemeProvider';
import Theme from './Theme';

startConnectivityMonitor(`${SUPABASE_URL}/auth/v1/health`);

const queryClient = new QueryClient({
	// A refused offline write would otherwise be reported by whichever caller made it, if it reports anything
	mutationCache: new MutationCache({
		onError: (error) => {
			if (error instanceof OfflineError) enqueueSnackbar(error.message, { variant: 'warning', key: 'offline-write' });
		},
	}),
	defaultOptions: {
		queries: {
			refetchOnWindowFocus: false,
			// Reload a stale query when a screen that uses it opens. It has to stay `true` and not `false`:
			// `false` ignores staleness, so a query that already has data would never load again, and the
			// invalidations on app resume and on reconnect (which only refetch what is on screen and mark
			// the rest stale) would be lost. That is how new group members and new items on someone's
			// list went missing until sign-out. Restored queries keep their old timestamps, so they are
			// stale and reload too. Offline, keep showing what we have.
			refetchOnMount: () => isOnline(),
			// moving between screens within a few seconds doesn't need to reload everything
			staleTime: 1000 * 30,
			// keep showing what we have while offline instead of pausing on a spinner
			networkMode: 'offlineFirst',
			retry: (failureCount) => isOnline() && failureCount < 3,
			// the saved copy is only a stand-in for offline use, so it can't be older than the persister's maxAge
			cacheTime: 1000 * 60 * 60 * 24 * 7,
		},
		// never hold a write back until the connection returns: it would fire later, out of context
		mutations: { networkMode: 'always' },
	},
});

// What was loaded is kept on the device so the app can still be read offline. It is the signed-in
// person's own data, so it is wiped on sign-out.
const CACHE_KEY = 'giftamizer-query-cache';
const cacheStorage = isNative
	? {
			getItem: async (key: string) => (await Preferences.get({ key })).value,
			setItem: async (key: string, value: string) => {
				await Preferences.set({ key, value });
			},
			removeItem: async (key: string) => {
				await Preferences.remove({ key });
			},
		}
	: {
			getItem: async (key: string) => window.localStorage.getItem(key),
			setItem: async (key: string, value: string) => window.localStorage.setItem(key, value),
			removeItem: async (key: string) => window.localStorage.removeItem(key),
		};
const persister = createAsyncStoragePersister({ storage: cacheStorage, key: CACHE_KEY, throttleTime: 2000 });

// back online: whatever was read while offline may be out of date
let wasOnline = isOnline();
subscribeOnline(() => {
	const nowOnline = isOnline();
	if (nowOnline && !wasOnline) queryClient.invalidateQueries();
	wasOnline = nowOnline;
});

// Query keys aren't per person (['items'], ['lists'], ...), so a sign-in as someone else without a
// sign-out in between (the dev account switcher does exactly that) must also wipe it. Otherwise the
// next launch restores the previous person's lists, and saving an item against one of them fails
// the items_lists -> lists(id, user_id) foreign key.
let cacheOwner: string | null = null;
supabase.auth.onAuthStateChange((event, session) => {
	const userId = session?.user.id ?? null;
	if (event === 'SIGNED_OUT' || (cacheOwner && userId && userId !== cacheOwner)) {
		queryClient.clear();
		persister.removeClient();
	}
	cacheOwner = event === 'SIGNED_OUT' ? null : userId ?? cacheOwner;
});

// Google Analytics
const TRACKING_ID = 'G-3YQD49G7SD';
ReactGA.initialize(TRACKING_ID);

function AppToaster() {
	const { resolvedTheme } = useTheme();
	// clear the system navigation and the mobile bottom nav (--toast-bottom in index.css), and side insets in landscape
	return (
		<Toaster
			richColors
			closeButton
			position='bottom-left'
			theme={resolvedTheme}
			offset={{ bottom: 'var(--toast-bottom)', left: 'calc(var(--sal) + 24px)', right: 'calc(var(--sar) + 24px)' }}
			mobileOffset={{ bottom: 'var(--toast-bottom)', left: 'calc(var(--sal) + 16px)', right: 'calc(var(--sar) + 16px)' }}
		/>
	);
}

// The app was started from closed by a giftamizer.com link: start the router on that page. Left to the
// appUrlOpen listener (NativeBridge), the app first renders "/" and a home-page redirect queued there can run
// after the link's navigation and win, so the link sometimes opened the home page instead.
// Once per app process: sessionStorage survives the reload into an over-the-air update, which must not
// jump back to the link that started the app.
const LAUNCH_LINK_HANDLED = 'giftamizer.launchLinkHandled';
async function startAtLaunchLink() {
	if (!isNative || sessionStorage.getItem(LAUNCH_LINK_HANDLED)) return;
	sessionStorage.setItem(LAUNCH_LINK_HANDLED, '1');
	try {
		// never hold the first render up for long if the bridge is slow to answer
		const launch = await Promise.race([CapacitorApp.getLaunchUrl(), new Promise<undefined>((resolve) => setTimeout(resolve, 1000))]);
		if (!launch?.url) return;
		const link = new URL(launch.url);
		if (link.host === APP_HOST && window.location.pathname === '/') {
			window.history.replaceState(null, '', `${link.pathname}${link.search}${link.hash}`);
		}
	} catch (error) {
		console.error('launch link', error);
	}
}

const root = ReactDOM.createRoot(document.getElementById('root') as HTMLElement);
startAtLaunchLink().finally(() => root.render(
	<PersistQueryClientProvider client={queryClient} persistOptions={{ persister, maxAge: 1000 * 60 * 60 * 24 * 7 }}>
		<SupabaseContextProvider client={supabase}>
			<ThemeProvider>
				<Theme />
				<AppToaster />
			</ThemeProvider>
		</SupabaseContextProvider>
	</PersistQueryClientProvider>
));
