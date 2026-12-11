import { useQuery } from '@tanstack/react-query';

import { useSupabase } from './useSupabase';
import { useGetProfile } from './useProfile';
import { useGetItems } from './useItems';
import { useGetGroups } from './useGroup';
import { useGetLists } from './useLists';
import { useGetTour } from './useTour';
import { TipId } from '../types';

export const TIP_IDS: TipId[] = ['tip_item_link', 'tip_claim', 'tip_lists', 'tip_item_order', 'tip_feed_notify'];

const ONBOARDING_COUNTS_QUERY_KEY = 'onboarding-counts';

type OnboardingCounts = {
	/** Someone besides you is in (or invited to) one of your groups. */
	hasOtherPeople: boolean;
	/** You've claimed (planned/purchased) someone else's item. */
	hasClaimed: boolean;
};

/**
 * The two checklist facts that aren't already in a cached query. Both only need
 * to know "at least one", so each is a `limit(1)` lookup. Refetched whenever a
 * checklist mounts, so progress made on another page shows up on return.
 */
const useOnboardingCounts = (groupIds: string[], enabled: boolean) => {
	const { client, user } = useSupabase();

	return useQuery({
		queryKey: [ONBOARDING_COUNTS_QUERY_KEY, groupIds.join(',')],
		enabled,
		// the key changes when you join/create a group - keep showing the last answer meanwhile, so the checklist doesn't blink out
		keepPreviousData: true,
		refetchOnMount: 'always',
		refetchOnWindowFocus: true,
		queryFn: async (): Promise<OnboardingCounts> => {
			const claimed = client
				.from('items')
				.select('id, status:items_status!inner(user_id)')
				.eq('status.user_id', user.id)
				.neq('user_id', user.id)
				.is('shopping_item', null)
				.limit(1);

			if (groupIds.length === 0) {
				const { data, error } = await claimed;
				if (error) throw error;
				return { hasOtherPeople: false, hasClaimed: (data?.length ?? 0) > 0 };
			}

			const [claimedResult, membersResult, externalResult] = await Promise.all([
				claimed,
				client.from('group_members').select('user_id').in('group_id', groupIds).neq('user_id', user.id).limit(1),
				client.from('external_invites').select('group_id').in('group_id', groupIds).limit(1),
			]);
			if (claimedResult.error) throw claimedResult.error;
			if (membersResult.error) throw membersResult.error;
			if (externalResult.error) throw externalResult.error;

			return {
				hasOtherPeople: (membersResult.data?.length ?? 0) > 0 || (externalResult.data?.length ?? 0) > 0,
				hasClaimed: (claimedResult.data?.length ?? 0) > 0,
			};
		},
	});
};

export type ChecklistStepId = 'item' | 'group' | 'invite' | 'list' | 'claim' | 'photo';

export interface ChecklistStep {
	id: ChecklistStepId;
	emoji: string;
	title: string;
	description: string;
	done: boolean;
	/** Where the row goes: a path, optionally with a dialog hash (or just a hash to stay on the page). */
	to: string;
	/** Can't really be done yet (e.g. inviting before you have a group) - the row is dimmed. */
	blocked?: boolean;
}

/**
 * The Getting Started checklist. Every step is read from real data - not from
 * "did you click the tour button" flags - so it ticks itself off however the
 * user gets there, and existing users start with their progress already shown.
 */
export const useChecklist = () => {
	const { data: tour, isLoading: tourLoading } = useGetTour();
	const { data: profile, isLoading: profileLoading } = useGetProfile();
	const { data: items, isLoading: itemsLoading } = useGetItems();
	const { data: groups, isLoading: groupsLoading } = useGetGroups();
	const { data: lists, isLoading: listsLoading } = useGetLists();

	const visible = !!tour?.welcome && !tour?.checklist_hidden;

	const joinedGroups = (groups ?? []).filter((g) => g.my_membership[0]?.invite === false);
	const pendingInvites = (groups ?? []).filter((g) => g.my_membership[0]?.invite === true);
	const ownedGroup = joinedGroups.find((g) => g.my_membership[0]?.owner);

	// Also needed while the welcome dialog is up: finishing it with every step done skips the checklist.
	const countsEnabled = !!tour && (!tour.welcome || !tour.checklist_hidden) && !groupsLoading;
	const { data: counts, isLoading: countsLoading } = useOnboardingCounts(
		joinedGroups.map((g) => g.id),
		countsEnabled
	);

	const steps: ChecklistStep[] = [
		{
			id: 'item',
			emoji: '🎁',
			title: 'Add your first gift idea',
			description: 'Start your wish list with something you’d love to get.',
			done: !!items?.some((i) => !i.deleted && !i.shopping_item),
			to: '/items#create-item',
		},
		{
			id: 'group',
			emoji: '👥',
			title: 'Create or join a group',
			description:
				pendingInvites.length > 0
					? `You’ve been invited to ${pendingInvites.length === 1 ? pendingInvites[0].name : `${pendingInvites.length} groups`}. Take a look!`
					: 'A group is a circle of people, like family or friends, who share wish lists.',
			done: joinedGroups.length > 0,
			to: pendingInvites.length > 0 ? '#group-invitations' : '/groups#new-group',
		},
		{
			id: 'invite',
			emoji: '✉️',
			title: 'Invite family & friends',
			description: ownedGroup
				? `Add people to ${ownedGroup.name} by email or with an invite link.`
				: joinedGroups.length > 0
					? 'Start a group of your own and invite people to it.'
					: 'Create a group first, then invite people to it.',
			done: !!counts?.hasOtherPeople,
			to: ownedGroup ? `/groups/${ownedGroup.id}#group-settings` : '/groups#new-group',
			blocked: joinedGroups.length === 0,
		},
		...(profile?.enable_lists
			? [
					{
						id: 'list' as const,
						emoji: '📋',
						title: 'Share a list with a group',
						description: 'Your items only show up in groups your lists are shared with.',
						done: !!lists?.some((l) => (l.groups?.length ?? 0) > 0),
						to: '/lists',
						blocked: joinedGroups.length === 0,
					},
				]
			: []),
		{
			id: 'claim',
			emoji: '🛒',
			title: 'Claim a gift for someone',
			description: 'Mark what you’re buying so nobody doubles up.',
			done: !!counts?.hasClaimed,
			to: joinedGroups.length > 0 ? `/groups/${joinedGroups[0].id}` : '/groups',
			blocked: joinedGroups.length === 0,
		},
		{
			id: 'photo',
			emoji: '📷',
			title: 'Add a profile photo',
			description: 'Help your family and friends recognize you.',
			done: !!profile?.image,
			to: '/account',
		},
	];

	const doneCount = steps.filter((s) => s.done).length;

	return {
		steps,
		doneCount,
		total: steps.length,
		allDone: doneCount === steps.length,
		visible,
		isLoading: tourLoading || profileLoading || itemsLoading || groupsLoading || listsLoading || (countsEnabled && countsLoading),
	};
};
