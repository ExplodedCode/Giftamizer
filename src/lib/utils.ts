import * as React from 'react';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
	return twMerge(clsx(inputs));
}

/**
 * Only same-site paths are valid post-login destinations. Anything else (a full
 * URL, "//host", "/\\host") falls back, so a crafted ?redirectTo= link can't send
 * someone to another site after they sign in.
 */
export const safeRedirect = (value: string | null | undefined, fallback = '/') => (value && /^\/(?![/\\])/.test(value) ? value : fallback);

/**
 * Media-query hook for the few places responsive behavior must branch in JS
 * (ItemCard's desktop/mobile trees, dialog fullscreen handling, etc.).
 * Breakpoint values mirror MUI's: sm 600, md 900, lg 1200, xl 1536.
 */
export function useMediaQuery(query: string): boolean {
	const subscribe = React.useCallback(
		(callback: () => void) => {
			const mql = window.matchMedia(query);
			mql.addEventListener('change', callback);
			return () => mql.removeEventListener('change', callback);
		},
		[query]
	);

	return React.useSyncExternalStore(
		subscribe,
		() => window.matchMedia(query).matches,
		() => false
	);
}

/** Matches MUI's theme.breakpoints.down('md') — used by fullscreen dialogs. */
export function useIsMobile(): boolean {
	return useMediaQuery('(max-width: 899.95px)');
}

/** id of the signed-in layout's scroll box (Navigation.tsx). The page itself doesn't scroll there. */
export const APP_SCROLL_ID = 'app-scroll';

/** The signed-in layout's scroll box, or the page's scrolling element on pages without the layout. */
export function getAppScroller(): Element | null {
	return document.getElementById(APP_SCROLL_ID) ?? document.scrollingElement;
}

/**
 * A random v4 UUID. crypto.randomUUID only exists in secure contexts (https or localhost), so a dev
 * server opened by LAN address (http://192.168.x.x) falls back to getRandomValues, which works everywhere.
 */
export function randomId(): string {
	if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
	const bytes = crypto.getRandomValues(new Uint8Array(16));
	bytes[6] = (bytes[6] & 0x0f) | 0x40;
	bytes[8] = (bytes[8] & 0x3f) | 0x80;
	const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
