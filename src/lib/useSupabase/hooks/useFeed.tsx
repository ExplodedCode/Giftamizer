import * as React from 'react';
import { InfiniteData, useInfiniteQuery, useIsRestoring, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { isOnline } from '../../connectivity';
import { useSupabase } from './useSupabase';
import { FeedCursor, FeedEvent, FeedPage, ProfileType } from '../types';
import { getSignedUrls, SignedUrlRequest } from '../storageUrls';

export const FEED_QUERY_KEY = ['feed'];
const FEED_UNREAD_QUERY_KEY = ['feed', 'unread'];
const PROFILE_QUERY_KEY = ['profile'];
const PAGE_SIZE = 30;

const hasImage = (token: number | null | undefined) => token !== null && token !== undefined && token !== -1;

/**
 * Feed events come from the get_feed() RPC (see Giftamizer-Supabase 0016).
 * The RPC returns image *tokens/ids*; buckets are private, so every page is
 * signed in one batch per bucket here.
 */
async function resolveFeedImages(client: ReturnType<typeof useSupabase>['client'], events: FeedEvent[]): Promise<FeedEvent[]> {
	const avatars: SignedUrlRequest[] = [];
	const groups: SignedUrlRequest[] = [];
	const items: SignedUrlRequest[] = [];

	events.forEach((e) => {
		if (e.actor && hasImage(e.actor.avatar_token)) avatars.push({ path: e.actor.user_id, version: e.actor.avatar_token });
		if (e.group && hasImage(e.group.image_token)) groups.push({ path: e.group.id, version: e.group.image_token });
		// no updated_at from get_feed (yet): reuses any cached URL for the photo still in date
		if (e.item?.first_image_id) items.push({ path: `${e.item.id}/${e.item.first_image_id}`, version: e.item.updated_at });
	});

	const [avatarUrls, groupUrls, itemUrls] = await Promise.all([
		getSignedUrls(client, 'avatars', avatars),
		getSignedUrls(client, 'groups', groups),
		getSignedUrls(client, 'items', items),
	]);

	return events.map((e) => ({
		...e,
		actor: e.actor ? { ...e.actor, image: avatarUrls[e.actor.user_id] } : null,
		group: e.group ? { ...e.group, image: groupUrls[e.group.id] } : null,
		item: e.item ? { ...e.item, image: e.item.first_image_id ? itemUrls[`${e.item.id}/${e.item.first_image_id}`] : undefined } : null,
	}));
}

/** Paged feed of changes made by other people. Newest first. */
export const useGetFeed = () => {
	const { client } = useSupabase();
	const queryClient = useQueryClient();
	const isRestoring = useIsRestoring();

	// Opening the feed starts again from the newest page. The cache kept on the device can hold every
	// page scrolled through last time, and refetching an infinite query reloads all of its pages, one
	// after another. Trimmed before the query below subscribes, so its refetch-on-mount loads one page.
	// Offline nothing is refetched, so the older pages are kept to read.
	const trimmed = React.useRef(false);
	if (!isRestoring && !trimmed.current) {
		trimmed.current = true;
		if (isOnline()) {
			queryClient.setQueryData<InfiniteData<FeedPage>>(FEED_QUERY_KEY, (data) =>
				data && data.pages.length > 1 ? { pages: data.pages.slice(0, 1), pageParams: data.pageParams.slice(0, 1) } : data,
			);
		}
	}

	return useInfiniteQuery({
		queryKey: FEED_QUERY_KEY,
		queryFn: async ({ pageParam }: { pageParam?: FeedCursor }): Promise<FeedPage> => {
			const { data, error } = await client.rpc('get_feed', {
				_before: pageParam?.before ?? null,
				_before_id: pageParam?.before_id ?? null,
				_limit: PAGE_SIZE,
			});
			if (error) throw error;

			const rows = (data ?? []) as unknown as FeedEvent[];
			const events = await resolveFeedImages(client, rows);
			const last = rows[rows.length - 1];

			return {
				events,
				nextCursor: rows.length === PAGE_SIZE && last ? { before: last.created_at, before_id: last.id } : undefined,
			};
		},
		getNextPageParam: (lastPage: FeedPage) => lastPage.nextCursor,
		// the app-wide default is refetchOnMount: false - a feed must be fresh when opened
		refetchOnMount: 'always',
		staleTime: 0,
	});
};

/**
 * Number of unseen feed events (capped at 99 by the database). Polled - the activity table is not on realtime.
 * Pass enabled=false when the user has turned the Feed off, so nothing is fetched.
 */
export const useFeedUnreadCount = (enabled: boolean = true) => {
	const { client, user } = useSupabase();

	return useQuery({
		queryKey: FEED_UNREAD_QUERY_KEY,
		queryFn: async (): Promise<number> => {
			const { data, error } = await client.rpc('get_feed_unread_count');
			if (error) throw error;
			return (data as number) ?? 0;
		},
		enabled: !!user && enabled,
		refetchInterval: 120_000,
		refetchOnWindowFocus: true,
		refetchOnMount: 'always',
		retry: 1,
	});
};

/** Marks everything currently in the feed as seen (clears the unread badge). */
export const useMarkFeedSeen = () => {
	const queryClient = useQueryClient();
	const { client, user } = useSupabase();

	return useMutation(
		async (): Promise<string> => {
			const seenAt = new Date().toISOString();
			const { error } = await client.from('profiles').update({ feed_seen_at: seenAt }).eq('user_id', user.id);
			if (error) throw error;
			return seenAt;
		},
		{
			onSuccess: (seenAt) => {
				queryClient.setQueryData(FEED_UNREAD_QUERY_KEY, 0);
				queryClient.setQueryData<ProfileType | undefined>(PROFILE_QUERY_KEY, (profile) => (profile ? { ...profile, feed_seen_at: seenAt } : profile));
			},
		},
	);
};

/**
 * Turns feed notifications on or off (profiles.feed_notify). Optimistic, so the switch moves at once.
 * The backend's send_feed_notifications job (Giftamizer-Supabase 0027) sends them, only for the
 * categories the person shows in their feed, 2-3 minutes after the last change on purpose (a new
 * item is put on its lists just after it's saved, and a burst becomes one notification; the
 * migration's header has the full reasoning).
 */
export const useUpdateFeedNotify = () => {
	const queryClient = useQueryClient();
	const { client, user } = useSupabase();

	return useMutation(
		async (notify: boolean): Promise<boolean> => {
			const { error } = await client.from('profiles').update({ feed_notify: notify }).eq('user_id', user.id);
			if (error) throw error;
			return notify;
		},
		{
			onMutate: async (notify) => {
				await queryClient.cancelQueries(PROFILE_QUERY_KEY);
				const previous = queryClient.getQueryData<ProfileType>(PROFILE_QUERY_KEY);
				queryClient.setQueryData<ProfileType | undefined>(PROFILE_QUERY_KEY, (profile) => (profile ? { ...profile, feed_notify: notify } : profile));
				return { previous };
			},
			onError: (_error, _notify, context) => {
				if (context?.previous) queryClient.setQueryData(PROFILE_QUERY_KEY, context.previous);
			},
		},
	);
};

/** Saves the list of hidden feed categories. Optimistic, so rapid toggles compose. */
export const useUpdateFeedHidden = () => {
	const queryClient = useQueryClient();
	const { client, user } = useSupabase();

	return useMutation(
		async (hidden: string[]): Promise<string[]> => {
			const { error } = await client.from('profiles').update({ feed_hidden: hidden }).eq('user_id', user.id);
			if (error) throw error;
			return hidden;
		},
		{
			onMutate: async (hidden) => {
				await queryClient.cancelQueries(PROFILE_QUERY_KEY);
				const previous = queryClient.getQueryData<ProfileType>(PROFILE_QUERY_KEY);
				queryClient.setQueryData<ProfileType | undefined>(PROFILE_QUERY_KEY, (profile) => (profile ? { ...profile, feed_hidden: hidden } : profile));
				return { previous };
			},
			onError: (_error, _hidden, context) => {
				if (context?.previous) queryClient.setQueryData(PROFILE_QUERY_KEY, context.previous);
			},
			onSettled: () => {
				// the visible set (and the unread count) changed server-side
				queryClient.invalidateQueries(FEED_QUERY_KEY);
			},
		},
	);
};
