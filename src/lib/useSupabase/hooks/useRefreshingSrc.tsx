import * as React from 'react';

import { useSupabase } from './useSupabase';
import { isExpiredSignedUrl, resignUrl } from '../storageUrls';
import { isOnline } from '../../connectivity';

/**
 * Keeps an image working when its signed URL has run out: data restored from the
 * device or loaded hours ago still carries the URL it was signed with.
 *
 * An expired URL is replaced before it is ever requested; one that fails to load
 * for another reason is replaced once. Call `onError` from an <img>'s error event,
 * or `onStatus` from a Radix avatar's `onLoadingStatusChange`.
 */
export function useRefreshingSrc(src?: string | null) {
	const { client } = useSupabase();
	const [fresh, setFresh] = React.useState<{ from: string; to?: string } | null>(null);
	// the last src a replacement was tried for: a second failure is final, so nothing loops
	const tried = React.useRef<string | null>(null);

	const refresh = React.useCallback(
		(from: string) => {
			if (tried.current === from) return;
			tried.current = from;
			resignUrl(client, from).then((to) => setFresh({ from, to }));
		},
		[client]
	);

	React.useEffect(() => {
		if (src && isExpiredSignedUrl(src)) refresh(src);
	}, [src, refresh]);

	const replaced = src && fresh?.from === src ? fresh : null;
	// while the new URL is being signed, an expired one is held back rather than requested
	const current = replaced ? replaced.to ?? src : src && isExpiredSignedUrl(src) && tried.current !== src ? undefined : src;

	const onError = React.useCallback(() => {
		// offline, a failed load says nothing about the URL
		if (src && isOnline()) refresh(src);
	}, [src, refresh]);

	const onStatus = React.useCallback(
		(status: 'idle' | 'loading' | 'loaded' | 'error') => {
			if (status === 'error') onError();
		},
		[onError]
	);

	return { src: current ?? undefined, onError, onStatus };
}
