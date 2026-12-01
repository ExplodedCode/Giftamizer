import React from 'react';

import { useParams } from 'react-router-dom';
import { useSupabase, useGetGroupMembers, useGetGroups, useGetMemberItems } from '../lib/useSupabase';

import { ArrowRight, Filter } from 'lucide-react';

import NotFound from '../components/NotFound';
import ItemCard, { ItemCardSkeletonList } from '../components/ItemCard';
import { DemoStatusButton } from '../components/ItemStatus';
import { Tip } from '../components/onboarding/Tip';
import { ItemStatuses, MemberItemType } from '../lib/useSupabase/types';
import { sortItems } from '../lib/itemOrder';
import GroupPreview from './GroupPreview';

import { cn } from '../lib/utils';
import { PageHeader } from '../components/ui/page-header';
import { Popover, PopoverContent, PopoverTrigger } from '../components/ui/popover';
import { LabeledSwitch } from '../components/ui/switch';

/**
 * /groups/:group/:user. Your own entry (and your own child lists) open an
 * editable preview of what the group sees; anyone else's open their items.
 * Two components, keyed by the param, so navigating between them remounts
 * instead of changing which hooks run.
 */
export default function Member() {
	const { user: userID } = useParams();
	const { user } = useSupabase();

	return userID?.split('_')[0] === user.id ? <GroupPreview key={userID} /> : <MemberItems key={userID} />;
}

function MemberItems() {
	const { group: groupID, user: userID } = useParams();

	const { user } = useSupabase();
	const { data: groups, isLoading: groupsLoading } = useGetGroups();
	const { data: members, isLoading: membersLoading } = useGetGroupMembers(groupID!);

	const user_id = userID!.split('_')[0] ?? userID!;
	const list_id = userID!.split('_')[1] ?? undefined;
	const { data: items, isLoading: memberLoading } = useGetMemberItems(groupID!, user_id, list_id);

	const [showUnavailableItems, setShowUnavailableItems] = React.useState<boolean>(false);

	const filterItems = (item: MemberItemType) => {
		let show = true;

		if (!showUnavailableItems) {
			if (item.status !== undefined && item.status?.user_id !== user.id && (item.status?.status === ItemStatuses.unavailable || item.status?.status === ItemStatuses.planned)) {
				show = false;
			}
		}

		return show;
	};

	const filterActive = !showUnavailableItems && items?.filter((i) => !i.archived && !i.deleted)?.filter(filterItems).length !== items?.length && items?.length !== 0;

	return (
		<>
			{groupsLoading || membersLoading || memberLoading ? (
				<div className='mx-auto max-w-5xl px-4 pt-4 pb-12'>
					<ItemCardSkeletonList />
				</div>
			) : (
				<>
					{userID && groups?.find((g) => g.id === groupID && !g.my_membership[0].invite) && members?.find((m) => m.user_id === userID && !m.invite) ? (
						<>
							<PageHeader
								crumbs={[
									{ label: groups?.find((g) => g.id === groupID)?.name, to: `/groups/${groups?.find((g) => g.id === groupID)?.id}` },
									{
										label: `${members?.find((m) => m.user_id === userID)?.profile.first_name} ${members?.find((m) => m.user_id === userID)?.profile.last_name}`,
									},
								]}
								actions={
									<Popover>
										<PopoverTrigger asChild>
											<button
												type='button'
												aria-label='Filter items'
												className='relative flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50'
											>
												<Filter className={cn('size-5', filterActive && 'text-primary')} />
												{filterActive && <span className='absolute top-1.5 right-1.5 size-2 rounded-full bg-destructive' />}
											</button>
										</PopoverTrigger>
										<PopoverContent align='end' className='w-auto'>
											<LabeledSwitch label='Show Claimed Items' checked={showUnavailableItems} onCheckedChange={(checked) => setShowUnavailableItems(checked === true)} />
										</PopoverContent>
									</Popover>
								}
							/>

							<div className='mx-auto max-w-5xl px-4'>
								<div className='mt-8 mb-4 text-center'>
									<h1 className='text-3xl font-semibold tracking-tight'>
										{members?.find((m) => m.user_id === userID)?.profile.first_name} {members?.find((m) => m.user_id === userID)?.profile.last_name}
									</h1>
									{members?.find((m) => m.user_id === userID)?.profile.bio && (
										<p className='mt-2 text-muted-foreground whitespace-pre-wrap'>{members?.find((m) => m.user_id === userID)?.profile.bio}</p>
									)}
								</div>

								<div className='flex flex-col gap-3 pb-12'>
									{items && items.length > 0 && (
										<Tip id='tip_claim' title='Tap a gift’s status to claim it'>
											<div className='flex flex-wrap items-center gap-1 sm:gap-1.5'>
												<DemoStatusButton variant='available' size='sm'>
													Available
												</DemoStatusButton>
												<ArrowRight className='size-3 shrink-0' />
												<DemoStatusButton variant='planned' size='sm'>
													Planned
												</DemoStatusButton>
												<ArrowRight className='size-3 shrink-0' />
												<DemoStatusButton variant='purchased' size='sm'>
													Purchased
												</DemoStatusButton>
											</div>
											<p>
												Others in the group see it’s taken, so nobody doubles up.
												{!list_id && ` ${members?.find((m) => m.user_id === userID)?.profile.first_name ?? 'They'} never sees who claimed what.`}
											</p>
											<p>Gifts someone else already claimed are hidden. Use the filter at the top to show them.</p>
										</Tip>
									)}

									{sortItems(items?.filter((i) => !i.archived && !i.deleted)?.filter(filterItems) ?? [])
										.map((item, index) => (
											<ItemCard index={index} key={item.id} item={item} />
										))}

									{items?.filter((i) => !i.archived && !i.deleted)?.filter(filterItems).length === 0 && (
										<div className='mt-24 text-center'>
											<p className='text-xl font-medium'>No {items?.length !== 0 ? 'available ' : ''}items are shared with this group.</p>
										</div>
									)}
								</div>
							</div>
						</>
					) : (
						<NotFound />
					)}
				</>
			)}
		</>
	);
}
