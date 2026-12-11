import React from 'react';

import { useParams } from 'react-router-dom';
import { useSupabase, useGetGroupMembers, useGetGroups, useGetMemberItems, useBlockedUserIds, useUnblockUser } from '../lib/useSupabase';
import { useSnackbar } from '../lib/snackbar';
import { errorMessage } from '../lib/contentFilter';

import { ArrowRight, Ban, Filter } from 'lucide-react';

import NotFound from '../components/NotFound';
import SafetyMenu, { SafetyMenuReport } from '../components/SafetyMenu';
import { Button } from '../components/ui/button';
import ItemCard, { ItemCardSkeletonList } from '../components/ItemCard';
import ItemDetailDialog from '../components/ItemDetail';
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

	const { enqueueSnackbar } = useSnackbar();
	const blockedIds = useBlockedUserIds();
	const unblockUser = useUnblockUser();
	const blocked = blockedIds.has(user_id);

	const member = members?.find((m) => m.user_id === userID);
	const memberName = member ? `${member.profile.first_name} ${member.profile.last_name}`.trim() : '';
	// A separate (child) list is listed as its own member: its "email" holds the managing parent's name.
	const ownerName = member?.child_list ? member.profile.email : memberName;
	const safetyReports: SafetyMenuReport[] = member?.child_list
		? [{ type: 'list', id: list_id!, userId: user_id, groupId: groupID, name: memberName, label: 'Report list' }]
		: [{ type: 'user', id: user_id, userId: user_id, groupId: groupID, name: memberName, label: `Report ${member?.profile.first_name || 'user'}` }];

	const handleUnblock = () =>
		unblockUser
			.mutateAsync(user_id)
			.then(() => enqueueSnackbar(`You unblocked ${ownerName}.`, { variant: 'success' }))
			.catch((err) => enqueueSnackbar(`Unable to unblock ${ownerName}. ${errorMessage(err)}`, { variant: 'error' }));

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
									<>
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

										<SafetyMenu reports={safetyReports} person={{ id: user_id, name: ownerName || 'this person' }} />
									</>
								}
							/>

							<div className='mx-auto max-w-5xl px-4'>
								<div className='mt-8 mb-4 text-center'>
									<h1 className='text-3xl font-semibold tracking-tight'>
										{members?.find((m) => m.user_id === userID)?.profile.first_name} {members?.find((m) => m.user_id === userID)?.profile.last_name}
									</h1>
									{!blocked && members?.find((m) => m.user_id === userID)?.profile.bio && (
										<p className='mt-2 text-muted-foreground whitespace-pre-wrap'>{members?.find((m) => m.user_id === userID)?.profile.bio}</p>
									)}
								</div>

								{blocked ? (
									<div className='mx-auto mt-16 flex max-w-md flex-col items-center gap-3 pb-12 text-center'>
										<Ban className='size-8 text-muted-foreground' />
										<p className='text-xl font-medium'>You’ve blocked {ownerName || 'this person'}</p>
										<p className='text-sm text-muted-foreground'>You won’t see their lists, items or activity. They haven’t been told.</p>
										<Button variant='outline' loading={unblockUser.isLoading} onClick={handleUnblock}>
											Unblock
										</Button>
									</div>
								) : (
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
												<ItemCard index={index} key={item.id} item={item} groupId={groupID} ownerPersonName={ownerName} />
											))}

										{items?.filter((i) => !i.archived && !i.deleted)?.filter(filterItems).length === 0 && (
											<div className='mt-24 text-center'>
												<p className='text-xl font-medium'>No {items?.length !== 0 ? 'available ' : ''}items are shared with this group.</p>
											</div>
										)}

										{/* Opens from ?item=<id>, including items the claimed filter hides, so a shared link always works. */}
										<ItemDetailDialog items={items} isLoading={memberLoading} groupId={groupID} ownerPersonName={ownerName} />
									</div>
								)}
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
