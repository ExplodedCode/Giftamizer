import React from 'react';
import { useSnackbar } from '../lib/snackbar';

import { useGetItems } from '../lib/useSupabase';
import { sortItems } from '../lib/itemOrder';

import { Archive } from 'lucide-react';

import ItemCard, { ItemCardSkeletonList } from '../components/ItemCard';
import { EmptyState } from '../components/ui/empty-state';

export default function ItemArchive() {
	const { enqueueSnackbar } = useSnackbar();

	const { data: items, isLoading, isError, error } = useGetItems();

	React.useEffect(() => {
		if (isError) {
			enqueueSnackbar(`Unable to get items! ${(error as any).message}`, { variant: 'error' });
		}
	}, [isError, error, enqueueSnackbar]);

	return (
		<>
			<div className='mx-auto max-w-5xl px-4 pt-4 pb-12'>
				{!!items?.some((i) => i.archived) && (
					<p className='mb-4 text-center text-sm text-muted-foreground'>Archived items are hidden from your groups but kept here. Choose Unarchive from an item’s menu to bring it back.</p>
				)}

				<div className='flex flex-col gap-3'>
					{sortItems(items?.filter((i) => i.archived) ?? [])
						.map((item, index) => (
							<ItemCard index={index} key={item.id} item={item} editable />
						))}

					{items?.filter((i) => i.archived).length === 0 && (
						<EmptyState
							icon={<Archive />}
							title='Nothing archived'
							description='Archive gifts you’ve received or ideas you want to save for later. They’re hidden from your groups, and you can bring them back anytime. You’ll find Archive in each item’s menu.'
						/>
					)}
				</div>

				{isLoading && <ItemCardSkeletonList />}
			</div>
		</>
	);
}
