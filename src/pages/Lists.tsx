import React, { useEffect } from 'react';

import { useNavigate } from 'react-router-dom';

import { useDeleteList, useGetLists, useSaveListOrder, DEFAULT_LIST_ID } from '../lib/useSupabase/hooks';
import { ListType } from '../lib/useSupabase/types';

import { useSnackbar } from '../lib/snackbar';
import { cn } from '../lib/utils';
import { Baby, ClipboardList, EllipsisVertical, Pencil, Share2, Trash2, TriangleAlert } from 'lucide-react';

import ListCreate from '../components/ListCreate';
import ListUpdate from '../components/ListUpdate';
import SortableList, { DRAG_OVERLAY_CLASS, moveInOrder, noDragProps } from '../components/SortableList';
import { Tip } from '../components/onboarding/Tip';

import { Button } from '../components/ui/button';
import { Chip } from '../components/ui/chip';
import { ConfirmDialog } from '../components/ui/confirm-dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../components/ui/dropdown-menu';
import { PageHeader } from '../components/ui/page-header';
import { Spinner } from '../components/ui/spinner';
import { UserAvatar } from '../components/ui/avatar';

interface RenderListItemProps {
	list: ListType;
	handleListEdit?: (list: ListType) => void;
	/** The inert copy that follows the pointer while dragging. */
	overlay?: boolean;
}
function RenderListItem({ list, handleListEdit, overlay }: RenderListItemProps) {
	const { enqueueSnackbar } = useSnackbar();
	const navigate = useNavigate();

	const deleteList = useDeleteList();

	const [confirmDeleteOpen, setConfirmDeleteOpen] = React.useState(false);

	const handleDelete = async (id: string) => {
		await deleteList
			.mutateAsync(id)
			.then(() => {
				setConfirmDeleteOpen(false);
			})
			.catch((err) => {
				enqueueSnackbar(`Unable to delete list! ${err.message}`, { variant: 'error' });
			});
	};

	return (
		<div
			{...(overlay ? { inert: true } : {})}
			className={cn('group flex items-center gap-1 rounded-xl border border-border bg-card p-2 shadow-xs transition-shadow hover:shadow-sm', overlay && DRAG_OVERLAY_CLASS)}
		>
			<button type='button' onClick={() => navigate(`/lists/${list.id}`)} className='flex min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-lg p-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring/50'>
				<UserAvatar
					src={list.image}
					alt={list.name}
					fallback={list.child_list ? <Baby className='size-5' /> : <ClipboardList className='size-5' />}
					className={list.id === DEFAULT_LIST_ID ? 'size-10' : 'size-10 [&_[data-slot=avatar-fallback]]:bg-muted [&_[data-slot=avatar-fallback]]:text-muted-foreground'}
				/>

				<div className='flex min-w-0 flex-col gap-1'>
					<span className='truncate text-sm font-medium'>{list.name}</span>
					{list.groups.length === 0 ? (
						<span className='flex flex-col text-xs'>
							<span className='flex items-center gap-1 font-semibold text-status-planned'>
								<TriangleAlert className='size-3.5' />
								Not shared with any groups
							</span>
							<span className='text-muted-foreground'>Only you can see the items on this list.</span>
						</span>
					) : (
						<span className='flex flex-wrap gap-1'>
							{list.groups.map((g) => (
								<Chip key={g.id} size='sm'>
									{g.name}
								</Chip>
							))}
						</span>
					)}
				</div>
			</button>

			{list.groups.length === 0 && handleListEdit && (
				<Button {...noDragProps} requiresOnline variant='outline' size='sm' className='shrink-0' onClick={() => handleListEdit(list)}>
					<Share2 />
					Share
				</Button>
			)}

			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<button
						{...noDragProps}
						type='button'
						aria-label='list menu'
						className='flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50'
					>
						<EllipsisVertical className='size-5' />
					</button>
				</DropdownMenuTrigger>

				<DropdownMenuContent align='end'>
					<DropdownMenuItem
						onClick={() => {
							if (handleListEdit !== undefined) handleListEdit(list);
						}}
					>
						<Pencil />
						Edit
					</DropdownMenuItem>

					<DropdownMenuItem
						onClick={() => {
							setConfirmDeleteOpen(true);
						}}
						disabled={list.id === DEFAULT_LIST_ID} // don't allow delete of default list
					>
						<Trash2 />
						Delete
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>

			{!overlay && (
			<ConfirmDialog
				open={confirmDeleteOpen}
				onOpenChange={setConfirmDeleteOpen}
				title={`Delete ${list.name} List?`}
				description={`This action is permanent! Items assigned to this list will be unassigned${list.groups.length > 0 ? `, and the list will be removed from ${list.groups.length === 1 ? 'its group' : 'its groups'}` : ''}.`}
				confirmText='Yes, Delete it'
				destructive
				loading={deleteList.isLoading}
				onConfirm={() => handleDelete(list.id)}
			/>
			)}
		</div>
	);
}

const getListId = (list: ListType) => list.id;
const getListName = (list: ListType) => list.name;

export default function Lists() {
	const { enqueueSnackbar } = useSnackbar();
	const navigate = useNavigate();

	const { data: lists, isLoading, isError, error } = useGetLists();
	const [listEdit, setListEdit] = React.useState<ListType | null>(null);

	const saveListOrder = useSaveListOrder();
	const handleMove = (activeId: string, overId: string) => {
		const ids = lists?.map((l) => l.id) ?? [];
		const order = moveInOrder(ids, ids, activeId, overId);
		if (!order) return;
		saveListOrder.mutateAsync(order).catch((err) => {
			enqueueSnackbar(`Unable to save the new order! ${err.message}`, { variant: 'error' });
		});
	};

	useEffect(() => {
		if (isError) {
			enqueueSnackbar(`Unable to get lists! ${(error as any).message}`, { variant: 'error' });
		}
	}, [isError, error, enqueueSnackbar]);

	return (
		<>
			<PageHeader crumbs={[{ label: 'Lists' }]} />

			<div className='mx-auto max-w-xl px-4 pt-6 pb-12'>
				<Tip id='tip_lists' title='How lists work' className='mb-4'>
					<p>
						A list is a bundle of gift ideas you share with the groups you choose, so your family and your friends can each see a different list. An item shows up in a group only
						when it’s on a list that’s shared with that group.
					</p>
					<p>You can also make separate lists for kids or pets and manage them yourself.</p>
				</Tip>

				{lists && (
					<>
						<SortableList
							items={lists}
							getId={getListId}
							getLabel={getListName}
							onMove={handleMove}
							className='flex flex-col gap-2'
							renderItem={(list) => (
								<RenderListItem
									list={list}
									handleListEdit={(l) => {
										setListEdit(l);
										navigate('#list-edit'); // open dialog
									}}
								/>
							)}
							renderOverlay={(list) => <RenderListItem list={list} overlay />}
						/>

						{lists.length > 1 && <p className='mt-3 text-center text-xs text-muted-foreground'>Press and hold a list to move it.</p>}
					</>
				)}

				{isLoading && (
					<div className='mt-32 flex justify-center'>
						<Spinner size={32} />
					</div>
				)}
			</div>

			<ListCreate />

			<ListUpdate
				list={listEdit}
				onClose={() => {
					setListEdit(null);
					navigate('#'); // close dialog
				}}
			/>
		</>
	);
}
