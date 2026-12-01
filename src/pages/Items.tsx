import React from 'react';
import { useNavigate } from 'react-router-dom';
import { useSnackbar } from '../lib/snackbar';

import { useGetItems, useSaveItemOrder } from '../lib/useSupabase';
import { ItemSortMode, sortAllBy, sortItems } from '../lib/itemOrder';

import { ArrowDownAZ, ArrowUpDown, CalendarArrowDown, EllipsisVertical, Heart, Plus } from 'lucide-react';

import ItemCreate from '../components/ItemCreate';
import ItemCard, { ItemCardSkeletonList } from '../components/ItemCard';
import GettingStartedChecklist from '../components/onboarding/GettingStartedChecklist';
import { Tip } from '../components/onboarding/Tip';
import { GiftIcon } from '../components/SvgIcons';
import SortableItemList, { useMoveItemHandler } from '../components/SortableItemList';
import { Button } from '../components/ui/button';
import { ConfirmDialog } from '../components/ui/confirm-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from '../components/ui/dropdown-menu';
import { EmptyState } from '../components/ui/empty-state';

export default function Items() {
	const { enqueueSnackbar } = useSnackbar();
	const navigate = useNavigate();

	const { data: items, isLoading, isError, error } = useGetItems();

	React.useEffect(() => {
		if (isError) {
			enqueueSnackbar(`Unable to get items! ${(error as any).message}`, { variant: 'error' });
		}
	}, [isError, error, enqueueSnackbar]);

	const visibleItems = React.useMemo(() => sortItems(items?.filter((i) => !i.archived && !i.deleted) ?? []), [items]);
	const handleMove = useMoveItemHandler(visibleItems);

	// One-off sorts rewrite the custom order (inside each section), after a confirmation.
	const saveItemOrder = useSaveItemOrder();
	const [sortMode, setSortMode] = React.useState<ItemSortMode | null>(null);
	const handleSort = async () => {
		if (!sortMode || !items) return;

		await saveItemOrder
			.mutateAsync({ ...sortAllBy(items, sortMode), analyticsAction: sortMode === 'name' ? 'Sort Items by Name' : 'Sort Items by Date' })
			.then(() => {
				setSortMode(null);
			})
			.catch((err) => {
				enqueueSnackbar(`Unable to sort items! ${err.message}`, { variant: 'error' });
			});
	};

	return (
		<>
			<div className='mx-auto max-w-5xl px-4 pt-4 pb-12'>
				<GettingStartedChecklist />

				{visibleItems.length > 1 && (
					<Tip id='tip_item_order' title='Put your favorites first' className='mb-4'>
						<p>Press and hold an item, then drag it to reorder your list. Your groups see items in the same order.</p>
						<p className='flex flex-wrap items-center gap-x-1'>
							Use
							<EllipsisVertical className='inline size-3.5' aria-label='the item menu' />
							then
							<span className='inline-flex items-center gap-0.5 font-medium text-foreground'>
								<Heart className='size-3.5 fill-current text-festive' />
								Favorite
							</span>
							to pin your top picks to the top.
						</p>
					</Tip>
				)}

				{visibleItems.length > 1 && (
					<div className='mb-3 flex justify-end'>
						<DropdownMenu>
							<DropdownMenuTrigger asChild>
								<Button variant='ghost' size='sm' className='text-muted-foreground'>
									<ArrowUpDown />
									Sort
								</Button>
							</DropdownMenuTrigger>
							<DropdownMenuContent align='end'>
								<DropdownMenuLabel>Sort all items by</DropdownMenuLabel>
								<DropdownMenuItem onClick={() => setSortMode('date')}>
									<CalendarArrowDown />
									Date added (newest first)
								</DropdownMenuItem>
								<DropdownMenuItem onClick={() => setSortMode('name')}>
									<ArrowDownAZ />
									Name (A–Z)
								</DropdownMenuItem>
							</DropdownMenuContent>
						</DropdownMenu>
					</div>
				)}

				<SortableItemList
					items={visibleItems}
					onMove={handleMove}
					renderItem={(item, index) => <ItemCard index={index} item={item} editable />}
					renderOverlay={(item) => <ItemCard index={-1} item={item} editable overlay />}
				/>

				{items && visibleItems.length === 0 && (
					<EmptyState
						icon={<GiftIcon />}
						title='Your wish list is empty'
						description='Add things you’d love to get, like products, experiences or anything else. Paste a store link and we’ll fill in the details for you.'
						actions={
							<Button onClick={() => navigate('#create-item')}>
								<Plus />
								Add your first gift idea
							</Button>
						}
					/>
				)}

				{isLoading && <ItemCardSkeletonList />}
			</div>

			<ConfirmDialog
				open={sortMode !== null}
				onOpenChange={(open) => {
					if (!open) setSortMode(null);
				}}
				title={sortMode === 'name' ? 'Sort items by name?' : 'Sort items by date added?'}
				description='This replaces your custom order everywhere your items are shown, including in your groups. Favorite items stay on top.'
				confirmText='Sort'
				loading={saveItemOrder.isLoading}
				onConfirm={handleSort}
			/>

			<ItemCreate />
		</>
	);
}
