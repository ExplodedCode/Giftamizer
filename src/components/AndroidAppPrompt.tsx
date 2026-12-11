import * as React from 'react';
import { useLocation } from 'react-router-dom';

import { Capacitor } from '@capacitor/core';
import { X } from 'lucide-react';

import { Button } from './ui/button';
import { APP_HOST, isNative } from '../lib/platform';

const PACKAGE = 'com.giftamizer.giftamizer';
const PLAY_STORE_URL = `https://play.google.com/store/apps/details?id=${PACKAGE}`;

// Dismissing hides the prompt on this browser for a while, not forever: people change phones and minds.
const DISMISSED_KEY = 'giftamizer.appPromptDismissed';
const DISMISS_FOR_MS = 30 * 24 * 60 * 60 * 1000;

/**
 * A real browser on an Android phone, and never the Giftamizer app. Two independent checks keep it out of
 * the app: Capacitor's own native flag (asked again now, not only when this file loaded), and the WebView
 * marker "; wv)" every Android WebView puts in its user agent, which the app always runs in. The second also
 * skips other apps' in-app browsers, where intent: links often don't work anyway.
 */
function isAndroidBrowser() {
	if (isNative || Capacitor.isNativePlatform() || typeof navigator === 'undefined') return false;
	const ua = navigator.userAgent;
	return /Android/i.test(ua) && !/;\s*wv\)/i.test(ua);
}

function wasDismissedRecently() {
	try {
		const at = Number(localStorage.getItem(DISMISSED_KEY));
		return !!at && Date.now() - at < DISMISS_FOR_MS;
	} catch {
		return false; // storage blocked: show it, dismissing then only lasts for this page
	}
}

/**
 * Android only: offers the app to someone using the website in their phone's browser. The button opens
 * this same page in the app when it's installed, and the Play Store listing when it isn't (Chrome's
 * intent: links do both in one tap). Links tapped elsewhere already open the app (App Links); this covers
 * an address typed into the browser or a link followed from giftamizer.com itself.
 *
 * Never shown in the iOS or Android app (see isAndroidBrowser). iOS browsers wait for the App Store release
 * (GitHub issue #111).
 */
export default function AndroidAppPrompt() {
	const location = useLocation();
	const [hidden, setHidden] = React.useState(() => !isAndroidBrowser() || wasDismissedRecently());

	if (hidden) return null;

	// Same page in the app. The #hash is left out: it opens dialogs here, and a second # would end the intent's path.
	const path = `${location.pathname}${location.search}`;
	const openInApp = `intent://${APP_HOST}${path}#Intent;scheme=https;package=${PACKAGE};S.browser_fallback_url=${encodeURIComponent(PLAY_STORE_URL)};end`;

	const dismiss = () => {
		try {
			localStorage.setItem(DISMISSED_KEY, String(Date.now()));
		} catch {
			// storage blocked: hidden until the page reloads
		}
		setHidden(true);
	};

	return <PromptBar openInApp={openInApp} onDismiss={dismiss} />;
}

/**
 * The bar itself, across the top of the page. It publishes its height as --app-prompt-h, which index.css adds
 * to --sat (the top inset every page header already pads by), so headers and content move down below it
 * instead of being covered.
 */
function PromptBar({ openInApp, onDismiss }: { openInApp: string; onDismiss: () => void }) {
	const bar = React.useRef<HTMLDivElement>(null);

	React.useLayoutEffect(() => {
		const el = bar.current;
		if (!el) return;
		const root = document.documentElement;
		const update = () => root.style.setProperty('--app-prompt-h', `${el.offsetHeight}px`);
		update();
		const observer = new ResizeObserver(update);
		observer.observe(el);
		return () => {
			observer.disconnect();
			root.style.removeProperty('--app-prompt-h');
		};
	}, []);

	return (
		<div
			ref={bar}
			data-slot='app-prompt'
			role='region'
			aria-label='Giftamizer app'
			className='fixed inset-x-0 top-0 z-[45] border-b border-primary/25 bg-card text-card-foreground pr-[var(--sar)] pl-[var(--sal)]'
		>
			<div className='mx-auto flex max-w-3xl items-center gap-3 px-4 py-2.5'>
				<img src='/android-chrome-192x192.png' alt='' className='size-9 shrink-0 rounded-lg' />
				<div className='flex min-w-0 flex-1 flex-col'>
					<span className='text-sm font-semibold'>Giftamizer is better in the app</span>
					<span className='text-xs text-muted-foreground'>Quicker to open, with notifications on your phone.</span>
				</div>
				<Button asChild size='sm' className='shrink-0'>
					<a href={openInApp}>Open app</a>
				</Button>
				<button
					type='button'
					aria-label='Not now'
					onClick={onDismiss}
					className='-mr-1 shrink-0 cursor-pointer rounded-md p-1 text-muted-foreground opacity-70 transition-opacity outline-none hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/50'
				>
					<X className='size-4' />
				</button>
			</div>
		</div>
	);
}
