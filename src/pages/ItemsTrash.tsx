import React from 'react';
import { useSnackbar } from '../lib/snackbar';

import { useEmptyTrash, useGetItems } from '../lib/useSupabase';
import { sortItems } from '../lib/itemOrder';

import { Trash2 } from 'lucide-react';

import ItemCard, { ItemCardSkeletonList } from '../components/ItemCard';
import { Button } from '../components/ui/button';
import { ConfirmDialog } from '../components/ui/confirm-dialog';
import { EmptyState } from '../components/ui/empty-state';

export default function ItemsTrash() {
	const { enqueueSnackbar } = useSnackbar();

	const { data: items, isLoading, isError, error } = useGetItems();

	const [confirmEmptyOpen, setConfirmEmptyOpen] = React.useState(false);

	React.useEffect(() => {
		if (isError) {
			enqueueSnackbar(`Unable to get items! ${(error as any).message}`, { variant: 'error' });
		}
	}, [isError, error, enqueueSnackbar]);

	const deletedItems = items && sortItems(items.filter((i) => i.deleted));

	const emptyTrash = useEmptyTrash();
	const handleEmptyTrash = async () => {
		await emptyTrash
			.mutateAsync(deletedItems?.map((i) => i.id)!)
			.then(() => {
				setConfirmEmptyOpen(false);
			})
			.catch((err) => {
				enqueueSnackbar(`Unable to empty trash! ${err.message}`, { variant: 'error' });
			});
	};

	return (
		<>
			<div className='mx-auto max-w-5xl px-4 pt-4 pb-12'>
				{deletedItems && deletedItems.length !== 0 && (
					<div className='mb-6 flex flex-col items-center gap-3'>
						<p className='text-center text-sm text-muted-foreground'>Deleted items wait here until you empty the Trash. Choose Restore from an item’s menu to put it back.</p>
						<Button
							variant='outline'
							className='border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive'
							onClick={() => setConfirmEmptyOpen(true)}
							loading={emptyTrash.isLoading}
						>
							Empty Trash
							<Trash2 />
						</Button>
					</div>
				)}

				<div className='flex flex-col gap-3'>
					{deletedItems?.map((item, index) => (
						<ItemCard index={index} key={item.id} item={item} editable />
					))}

					{deletedItems?.length === 0 && (
						<EmptyState icon={<Trash2 />} title='Trash is empty' description='Items you delete land here first, so anything deleted by mistake is easy to restore.' />
					)}
				</div>

				{isLoading && <ItemCardSkeletonList />}
			</div>

			<ConfirmDialog
				open={confirmEmptyOpen}
				onOpenChange={setConfirmEmptyOpen}
				title='Empty Trash?'
				description={`This action is permanent! ${deletedItems?.length === 1 ? 'The item' : `All ${deletedItems?.length} items`} in the trash will be deleted and cannot be recovered.`}
				confirmText='Yes, Empty it'
				destructive
				loading={emptyTrash.isLoading}
				onConfirm={handleEmptyTrash}
			/>
		</>
	);
}
