import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';

import { buzz } from '../lib/haptics';
import { isOnline } from '../lib/connectivity';
import { isNative } from '../lib/platform';
import { useSnackbar } from '../lib/snackbar';
import { getAppScroller } from '../lib/utils';
import { clearSignedUrlCache } from '../lib/useSupabase/storageUrls';

const TRIGGER_DISTANCE = 70; // px the indicator must be pulled before letting go refreshes
const MAX_DISTANCE = 110;
const RESISTANCE = 0.5; // the indicator moves half as far as the finger
const MIN_SPIN_MS = 600; // so a fast refetch still reads as a refresh

// A pull that starts here is a drag or a dialog gesture, never a refresh
const IGNORED_START = '[aria-roledescription="sortable"], [role="dialog"], [role="alertdialog"], input, textarea, [contenteditable="true"]';

/**
 * Pull down from the top of the page to reload what's on screen. Mobile app only: the browser has
 * its own refresh. Reloads every query in use and re-signs the photos, so a stale or expired image
 * is replaced too.
 */
export default function PullToRefresh() {
	const queryClient = useQueryClient();
	const { enqueueSnackbar } = useSnackbar();

	const [distance, setDistance] = React.useState(0);
	const [refreshing, setRefreshing] = React.useState(false);

	const refreshingRef = React.useRef(false);
	const distanceRef = React.useRef(0);
	const start = React.useRef<{ x: number; y: number } | null>(null);

	const setPull = (next: number) => {
		distanceRef.current = next;
		setDistance(next);
	};

	const refresh = React.useCallback(async () => {
		if (!isOnline()) {
			enqueueSnackbar("You're offline, so there's nothing new to load.", { variant: 'warning', key: 'offline-refresh' });
			return;
		}

		refreshingRef.current = true;
		setRefreshing(true);
		buzz();
		try {
			clearSignedUrlCache();
			await Promise.all([queryClient.invalidateQueries(), new Promise((resolve) => setTimeout(resolve, MIN_SPIN_MS))]);
		} finally {
			refreshingRef.current = false;
			setRefreshing(false);
		}
	}, [queryClient, enqueueSnackbar]);

	React.useEffect(() => {
		if (!isNative) return;

		const atTop = () => (getAppScroller()?.scrollTop ?? window.scrollY) <= 0;

		const onStart = (event: TouchEvent) => {
			start.current = null;
			if (refreshingRef.current || event.touches.length !== 1 || !atTop()) return;
			if (event.target instanceof Element && event.target.closest(IGNORED_START)) return;
			if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;
			start.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
		};

		const onMove = (event: TouchEvent) => {
			const origin = start.current;
			if (!origin) return;

			const dy = event.touches[0].clientY - origin.y;
			const dx = event.touches[0].clientX - origin.x;
			// scrolling the page, sideways swipes, or the page moved off the top: not a pull
			if (dy <= 0 || Math.abs(dx) > dy || !atTop()) {
				if (distanceRef.current > 0) setPull(0);
				if (dy <= 0 || !atTop()) start.current = null;
				return;
			}
			setPull(Math.min(dy * RESISTANCE, MAX_DISTANCE));
		};

		const onEnd = () => {
			const pulled = distanceRef.current;
			start.current = null;
			setPull(0);
			if (pulled >= TRIGGER_DISTANCE) void refresh();
		};

		window.addEventListener('touchstart', onStart, { passive: true });
		window.addEventListener('touchmove', onMove, { passive: true });
		window.addEventListener('touchend', onEnd, { passive: true });
		window.addEventListener('touchcancel', onEnd, { passive: true });
		return () => {
			window.removeEventListener('touchstart', onStart);
			window.removeEventListener('touchmove', onMove);
			window.removeEventListener('touchend', onEnd);
			window.removeEventListener('touchcancel', onEnd);
		};
	}, [refresh]);

	if (!isNative || (distance === 0 && !refreshing)) return null;

	// the indicator rests at the trigger distance while refreshing
	const shown = refreshing ? TRIGGER_DISTANCE : distance;
	const ready = distance >= TRIGGER_DISTANCE;

	return (
		<div
			aria-hidden={!refreshing}
			role={refreshing ? 'status' : undefined}
			className='pointer-events-none fixed top-[calc(3.5rem+var(--sat))] left-1/2 z-40 -ml-5 flex size-10 items-center justify-center rounded-full border border-border bg-card text-primary shadow-md'
			style={{ transform: `translateY(${shown - 44}px)`, opacity: Math.min(shown / TRIGGER_DISTANCE, 1), transition: distance === 0 ? 'transform 200ms, opacity 200ms' : undefined }}
		>
			<RefreshCw className={refreshing ? 'size-5 animate-spin' : 'size-5'} style={refreshing ? undefined : { transform: `rotate(${shown * 3 + (ready ? 180 : 0)}deg)` }} />
			{refreshing && <span className='sr-only'>Refreshing</span>}
		</div>
	);
}
