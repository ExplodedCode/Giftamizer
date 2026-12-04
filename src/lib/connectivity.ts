import * as React from 'react';

/**
 * Whether the backend is reachable. The app is read-only while this is false: writes are refused
 * before they leave the device (see the fetch guard in useSupabase/api.tsx), so nothing is queued
 * and nothing can fail later.
 *
 * `navigator.onLine` only says there is a network interface, not that the server answers, so a
 * failed request also flips this to offline and a periodic probe flips it back.
 */

export class OfflineError extends Error {
	constructor() {
		super("You're offline. Giftamizer is read-only until you're back online.");
		this.name = 'OfflineError';
	}
}

let online = typeof navigator === 'undefined' ? true : navigator.onLine;
const listeners = new Set<() => void>();
let probeTimer: ReturnType<typeof setTimeout> | undefined;
let probeUrl: string | undefined;

const PROBE_INTERVAL_MS = 5000;
const WATCH_INTERVAL_MS = 15000;

const emit = () => listeners.forEach((listener) => listener());

export const isOnline = () => online;

export function setOnline(next: boolean) {
	if (online === next) return;
	online = next;
	if (next) {
		clearTimeout(probeTimer);
		probeTimer = undefined;
	} else {
		scheduleProbe();
	}
	emit();
}

/** Asks the server, not the browser: any HTTP answer, even an error status, means it is reachable. */
async function check() {
	if (!probeUrl) return;
	try {
		await fetch(probeUrl, { method: 'GET', cache: 'no-store', signal: AbortSignal.timeout(4000) });
		setOnline(true);
	} catch {
		setOnline(false);
	}
}

const probe = async () => {
	probeTimer = undefined;
	if (online) return;
	await check();
	if (!online) scheduleProbe();
};

function scheduleProbe() {
	if (probeTimer || !probeUrl) return;
	probeTimer = setTimeout(probe, PROBE_INTERVAL_MS);
}

/** Starts watching. `url` is anything cheap on the backend that answers without credentials. */
export function startConnectivityMonitor(url: string) {
	probeUrl = url;
	window.addEventListener('offline', () => setOnline(false));
	// the browser says it has a network again; confirm the server answers before trusting it
	window.addEventListener('online', check);
	// the webview's own online flag misses cases like mobile data being switched off, so while the
	// app is in view, ask the server now and then, and again whenever the app comes back to the front
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'visible') check();
	});
	setInterval(() => {
		if (document.visibilityState === 'visible' && online) check();
	}, WATCH_INTERVAL_MS);
	if (!online) scheduleProbe();
}

export const subscribeOnline = (listener: () => void) => {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
};

export function useOnline() {
	return React.useSyncExternalStore(subscribeOnline, isOnline, () => true);
}
