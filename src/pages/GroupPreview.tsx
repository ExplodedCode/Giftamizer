import React from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useSnackbar } from '../lib/snackbar';

import { useGetGroups, useGetItems, useGetLists, useGetMemberItems, useGetProfile, useSupabase } from '../lib/useSupabase';
import { ListType, MemberItemType } from '../lib/useSupabase/types';
import { getGroupSharedLists, getGroupVisibleItems, sortItems } from '../lib/itemOrder';

import { Baby, ClipboardList, Eye } from 'lucide-react';

import ItemCard, { ItemCardSkeletonList } from '../components/ItemCard';
import ItemCreate from '../components/ItemCreate';
import NotFound from '../components/NotFound';
import SortableItemList, { useMoveItemHandler } from '../components/SortableItemList';
import { Button } from '../components/ui/button';
import { Chip } from '../components/ui/chip';
import { PageHeader } from '../components/ui/page-header';

/**
 * Your own items exactly as the members of a group see them, editable in place
 * (/groups/:group/:you, or /groups/:group/:you_:listId for one of your child
 * lists). Built from your own items cache rather than the member query, so
 * adding, editing, deleting, loving/pinning and reordering here show up on My
 * Items and your list pages at once (and vice versa).
 *
 * Items added here go on every one of your lists shared with this group, or
 * on the child list. Your child lists keep their claim buttons: you shop for
 * the child, so you can still mark what you're getting them.
 */
export default function GroupPreview() {
	const navigate = useNavigate();
	const { group: groupID, user: userID } = useParams();
	const { enqueueSnackbar } = useSnackbar();

	const { user } = useSupabase();
	const childListId = userID!.split('_')[1] ?? undefined;

	const { data: profile, isLoading: profileLoading } = useGetProfile();
	const { data: groups, isLoading: groupsLoading } = useGetGroups();
	const { data: lists, isLoading: listsLoading } = useGetLists();
	const { data: items, isLoading: itemsLoading, isError, error } = useGetItems();

	// Only for a child list: the claims on its items, merged into the cards below.
	const { data: childListMemberItems } = useGetMemberItems(groupID!, user.id, childListId, !!childListId);

	React.useEffect(() => {
		if (isError) {
			enqueueSnackbar(`Unable to get items! ${(error as any).message}`, { variant: 'error' });
		}
	}, [isError, error, enqueueSnackbar]);

	const group = groups?.find((g) => g.id === groupID && !g.my_membership[0].invite);
	const childList = childListId ? lists?.find((l) => l.id === childListId && l.child_list && l.groups.some((g) => g.id === groupID)) : undefined;
	const enableLists = !!profile?.enable_lists;

	const sharedLists = React.useMemo(() => (lists ? getGroupSharedLists(lists, groupID!) : []), [lists, groupID]);

	// What new items are added to. Memoized: ItemCreate seeds its picker from it when it opens.
	const defaultLists = React.useMemo<ListType[]>(() => (childList ? [childList] : enableLists ? sharedLists : []), [childList, enableLists, sharedLists]);
	// Without a shared list nothing added here would reach the group, so there's no add button.
	const canAdd = !!childList || !enableLists || sharedLists.length > 0;

	const visibleItems = React.useMemo(
		() => sortItems(getGroupVisibleItems(items ?? [], lists ?? [], groupID!, enableLists, childListId)),
		[items, lists, groupID, enableLists, childListId]
	);
	const handleMove = useMoveItemHandler(visibleItems);

	const displayItems = React.useMemo<MemberItemType[]>(() => {
		if (!childListId) return visibleItems;
		const statusById = new Map(childListMemberItems?.map((i) => [i.id, i.status]));
		return visibleItems.map((item) => ({ ...item, status: statusById.get(item.id) ?? undefined }));
	}, [visibleItems, childListId, childListMemberItems]);

	if (profileLoading || groupsLoading || listsLoading || itemsLoading) {
		return (
			<div className='mx-auto max-w-5xl px-4 pt-4 pb-12'>
				<ItemCardSkeletonList />
			</div>
		);
	}

	if (!group || (childListId && !childList)) return <NotFound />;

	return (
		<>
			<PageHeader crumbs={[{ label: group.name, to: `/groups/${group.id}` }, { label: childList ? childList.name : 'You' }]} />

			<div className='mx-auto max-w-5xl px-4'>
				<div className='mt-8 mb-4 text-center'>
					<span className='mb-2 inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs font-medium text-muted-foreground'>
						<Eye className='size-3.5' />
						Preview
					</span>
					<h1 className='text-3xl font-semibold tracking-tight'>{childList ? childList.name : 'Your items'}</h1>
					{childList?.bio && <p className='mt-2 whitespace-pre-wrap text-muted-foreground'>{childList.bio}</p>}
					<p className='mt-2 text-sm text-muted-foreground'>
						This is what members of {group.name} see. Press and hold an item to move it.
					</p>
				</div>

				<div className='mb-4 flex flex-wrap items-center justify-center gap-1.5 text-sm text-muted-foreground'>
					{childList ? (
						<>
							<span>New items you add here go on</span>
							<Chip size='sm' icon={<Baby />}>
								{childList.name}
							</Chip>
						</>
					) : !enableLists ? (
						<span>All of your items are visible to your groups.</span>
					) : sharedLists.length > 0 ? (
						<>
							<span>New items you add here go on</span>
							{sharedLists.map((l) => (
								<Chip key={l.id} size='sm' icon={<ClipboardList />} role='button' tabIndex={0} onClick={() => navigate(`/lists/${l.id}`)}>
									{l.name}
								</Chip>
							))}
						</>
					) : (
						<div className='flex w-full flex-col items-center gap-2 rounded-xl bg-status-planned/10 px-4 py-3 text-status-planned'>
							<span>None of your lists are shared with {group.name}, so its members can't see any of your items.</span>
							<Button asChild variant='outline' size='sm'>
								<Link to='/lists'>Manage lists</Link>
							</Button>
						</div>
					)}
				</div>

				<div className='pb-12'>
					<SortableItemList
						items={displayItems}
						onMove={handleMove}
						renderItem={(item, index) => <ItemCard index={index} item={item} editable showStatus={!!childListId} />}
						renderOverlay={(item) => <ItemCard index={-1} item={item} editable showStatus={!!childListId} overlay />}
					/>

					{displayItems.length === 0 && (
						<div className='mt-16 text-center'>
							<p className='mb-1 text-xl font-medium'>Members of {group.name} can't see any {childList ? 'items on this list' : 'of your items'} yet.</p>
							{canAdd && <p className='text-muted-foreground'>Use the + button to add one.</p>}
						</div>
					)}
				</div>
			</div>

			{canAdd && <ItemCreate defaultLists={defaultLists} />}
		</>
	);
}
