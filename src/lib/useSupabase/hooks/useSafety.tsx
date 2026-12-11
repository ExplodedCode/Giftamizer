import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

// Google Analytics
import ReactGA from 'react-ga4';

import { useSupabase } from './useSupabase';
import { GROUPS_QUERY_KEY } from './useGroup';
import { FEED_QUERY_KEY } from './useFeed';
import { CLAIMED_ITEMS_QUERY_KEY } from './useMember';
import { getSignedUrls } from '../storageUrls';

/**
 * Reporting and blocking (Apple guideline 1.2). See Giftamizer-Supabase 0028.
 *
 * Both are one-way hides: the database stops showing the blocker the blocked
 * person's items, lists and feed activity, and stops showing a reporter what
 * they reported. Nobody else is affected, and nobody is notified. Reports are
 * also logged for review.
 */

export const BLOCKED_USERS_QUERY_KEY = ['blocked_users'];

export type ReportTargetType = 'user' | 'item' | 'list' | 'group';
export type ReportReason = 'spam' | 'offensive' | 'harassment' | 'hate' | 'sexual' | 'other';

export const REPORT_REASONS: { value: ReportReason; label: string }[] = [
	{ value: 'offensive', label: 'Offensive or inappropriate' },
	{ value: 'harassment', label: 'Harassment or bullying' },
	{ value: 'hate', label: 'Hate speech' },
	{ value: 'sexual', label: 'Sexual content' },
	{ value: 'spam', label: 'Spam or scam' },
	{ value: 'other', label: 'Something else' },
];

export interface BlockedUser {
	blocked_id: string;
	created_at: string;
	profile: {
		user_id: string;
		first_name: string;
		last_name: string;
		avatar_token: number | null;
		image?: string;
	} | null;
}

export interface ContentReport {
	target_type: ReportTargetType;
	target_id: string;
	/** Who owns the content. For a user report, the user. */
	target_user_id?: string | null;
	group_id?: string | null;
	reason: ReportReason;
	details?: string;
}

export const useGetBlockedUsers = () => {
	const { client, user } = useSupabase();

	return useQuery({
		queryKey: BLOCKED_USERS_QUERY_KEY,
		queryFn: async (): Promise<BlockedUser[]> => {
			const { data, error } = await client
				.from('user_blocks')
				.select(
					`blocked_id,
					created_at,
					profile:profiles!user_blocks_blocked_id_fkey(
						user_id,
						first_name,
						last_name,
						avatar_token
					)`
				)
				.eq('blocker_id', user.id)
				.order('created_at', { ascending: false });
			if (error) throw error;

			const blocked = data as unknown as BlockedUser[];
			const avatarUrls = await getSignedUrls(
				client,
				'avatars',
				blocked.filter((b) => b.profile?.avatar_token && b.profile.avatar_token !== -1).map((b) => ({ path: b.blocked_id, version: b.profile!.avatar_token! }))
			);

			return blocked.map((b) => ({ ...b, profile: b.profile ? { ...b.profile, image: avatarUrls[b.blocked_id] } : null }));
		},
	});
};

/** The ids of everyone you've blocked, for filtering client-side lists (group member cards). */
export const useBlockedUserIds = (): Set<string> => {
	const { data } = useGetBlockedUsers();
	return new Set((data ?? []).map((b) => b.blocked_id));
};

/** Everything that can show another person's content. Refetched after a block, unblock or report. */
const useInvalidateSafetyQueries = () => {
	const queryClient = useQueryClient();

	return () =>
		Promise.all([
			queryClient.invalidateQueries(BLOCKED_USERS_QUERY_KEY),
			queryClient.invalidateQueries(GROUPS_QUERY_KEY),
			queryClient.invalidateQueries(FEED_QUERY_KEY),
			queryClient.invalidateQueries(CLAIMED_ITEMS_QUERY_KEY),
		]);
};

export const useBlockUser = () => {
	const { client, user } = useSupabase();
	const invalidate = useInvalidateSafetyQueries();

	return useMutation(
		async (blocked_id: string): Promise<string> => {
			const { error } = await client.from('user_blocks').upsert({ blocker_id: user.id, blocked_id }, { onConflict: 'blocker_id,blocked_id', ignoreDuplicates: true });
			if (error) throw error;
			return blocked_id;
		},
		{
			onSuccess: () => {
				ReactGA.event({ category: 'safety', action: 'Block User' });
				invalidate();
			},
		}
	);
};

export const useUnblockUser = () => {
	const { client, user } = useSupabase();
	const invalidate = useInvalidateSafetyQueries();

	return useMutation(
		async (blocked_id: string): Promise<string> => {
			const { error } = await client.from('user_blocks').delete().eq('blocker_id', user.id).eq('blocked_id', blocked_id);
			if (error) throw error;
			return blocked_id;
		},
		{
			onSuccess: () => {
				ReactGA.event({ category: 'safety', action: 'Unblock User' });
				invalidate();
			},
		}
	);
};

export const useReportContent = () => {
	const { client } = useSupabase();
	const invalidate = useInvalidateSafetyQueries();

	return useMutation(
		async (report: ContentReport): Promise<ContentReport> => {
			const { error } = await client.rpc('report_content', {
				_type: report.target_type,
				_target_id: report.target_id,
				_target_user_id: report.target_user_id ?? null,
				_reason: report.reason,
				_details: report.details?.trim() || null,
				_group_id: report.group_id ?? null,
			});
			if (error) throw error;
			return report;
		},
		{
			onSuccess: (report) => {
				ReactGA.event({ category: 'safety', action: `Report ${report.target_type}` });
				invalidate();
			},
		}
	);
};
