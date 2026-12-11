import React from 'react';
import { useSnackbar } from '../lib/snackbar';

import { useNavigate } from 'react-router-dom';
import { ShoppingCart, Users } from 'lucide-react';

import { useClaimedItems, useGetGroups } from '../lib/useSupabase';

import ItemCard, { ItemCardSkeletonList } from '../components/ItemCard';
import { ItemStatuses, MemberItemType } from '../lib/useSupabase/types';
import ItemCreate from '../components/ItemCreate';
import ItemDetailDialog, { ITEM_DETAIL_PARAM } from '../components/ItemDetail';

import { Button } from '../components/ui/button';
import { EmptyState } from '../components/ui/empty-state';
import { LabeledCheckbox } from '../components/ui/checkbox';
import { PageHeader } from '../components/ui/page-header';

export default function ShoppingList() {
	const { enqueueSnackbar } = useSnackbar();
	const navigate = useNavigate();

	const { data: items, isLoading, isError, error } = useClaimedItems();
	const { data: groups } = useGetGroups();

	// Someone else's claimed gifts open in the detail dialog; your own shopping items open the editor instead.
	const othersItems = React.useMemo(() => items?.filter((i) => i.shopping_item === null), [items]);

	// Share the gift's place on its owner's page in a group you're in, which works for everyone there
	// (this page only lists what you claimed). Falls back to this page when no such group is known.
	const getSharePath = React.useCallback(
		(item: MemberItemType) => {
			const myGroups = new Set(groups?.filter((g) => !g.my_membership[0]?.invite).map((g) => g.id));
			for (const { lists: list } of item.items_lists ?? []) {
				const shared = list?.lists_groups?.find((lg: { group_id: string }) => myGroups.has(lg.group_id));
				if (shared) {
					const member = list.child_list ? `${item.user_id}_${list.id}` : item.user_id;
					return `/groups/${shared.group_id}/${member}?${ITEM_DETAIL_PARAM}=${encodeURIComponent(item.id)}`;
				}
			}
			return undefined;
		},
		[groups]
	);

	React.useEffect(() => {
		if (isError) {
			enqueueSnackbar(`Unable to get items! ${(error as any).message}`, { variant: 'error' });
		}
	}, [isError, error, enqueueSnackbar]);

	const [hidePurchased, setHidePurchased] = React.useState<boolean>(false);

	const filterItems = (item: MemberItemType) => {
		let show = true;

		if (!hidePurchased) {
			if (item.status !== undefined && item.status?.status === ItemStatuses.unavailable) {
				show = false;
			}
		}

		return show;
	};

	return (
		<>
			<PageHeader
				crumbs={[{ label: 'Claimed Items' }]}
				actions={
					<LabeledCheckbox label='Show Purchased' checked={hidePurchased} onCheckedChange={(checked) => setHidePurchased(checked === true)} />
				}
			/>

			<div className='mx-auto max-w-5xl px-4 pt-4 pb-12'>
				<div className='flex flex-col gap-3'>
					{items
						?.filter((i) => !i.archived && !i.deleted)
						?.filter(filterItems)
						.map((item, index) => (
							<ItemCard index={index} key={item.id} item={item} editable={item.shopping_item !== null} />
						))}

					{items && items.filter((i) => !i.archived && !i.deleted).length === 0 && (
						<EmptyState
							icon={<ShoppingCart />}
							title='Nothing to shop for yet'
							description='When you mark someone’s gift as Planned or Purchased, it lands here so you have one list to shop from. Buying something that isn’t on anyone’s list? Add it with the cart button.'
							actions={
								<Button variant='outline' onClick={() => navigate('/groups')}>
									<Users />
									Browse your groups
								</Button>
							}
						/>
					)}

					{items && items.filter((i) => !i.archived && !i.deleted).length > 0 && items.filter((i) => !i.archived && !i.deleted).filter(filterItems).length === 0 && (
						<p className='mt-16 text-center text-muted-foreground'>Everything here is purchased. Turn on Show Purchased to see it.</p>
					)}
				</div>

				{isLoading && <ItemCardSkeletonList />}

				<ItemCreate shoppingItem />

				<ItemDetailDialog items={othersItems} isLoading={isLoading} getSharePath={getSharePath} />
			</div>
		</>
	);
}
