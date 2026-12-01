import React from 'react';

import { useQueryClient } from '@tanstack/react-query';

import { ITEMS_QUERY_KEY, useSaveItemOrder } from '../lib/useSupabase';
import { ItemType } from '../lib/useSupabase/types';
import { itemSection, moveItem } from '../lib/itemOrder';
import { useSnackbar } from '../lib/snackbar';

import SortableList from './SortableList';

/**
 * onMove handler for a SortableItemList showing `visibleItems` (any filtered
 * slice of the user's items): turns the drop into the user's whole new order
 * and saves it.
 */
export function useMoveItemHandler(visibleItems: ItemType[]) {
	const { enqueueSnackbar } = useSnackbar();
	const queryClient = useQueryClient();
	const { mutateAsync: saveItemOrder } = useSaveItemOrder();

	return React.useCallback(
		(activeId: string, overId: string) => {
			const allItems = queryClient.getQueryData<ItemType[]>(ITEMS_QUERY_KEY) ?? [];
			const update = moveItem(
				allItems,
				visibleItems.map((i) => i.id),
				activeId,
				overId
			);
			if (!update) return;

			saveItemOrder(update).catch((err) => {
				enqueueSnackbar(`Unable to save the new order! ${err.message}`, { variant: 'error' });
			});
		},
		[visibleItems, queryClient, saveItemOrder, enqueueSnackbar]
	);
}

export interface SortableItemListProps<T extends ItemType> {
	/** The visible items, already sorted with sortItems(). */
	items: T[];
	/** Called on drop; turn it into a whole new order with moveItem() and save it. */
	onMove: (activeId: string, overId: string) => void;
	renderItem: (item: T, index: number) => React.ReactNode;
	/** The ghost that follows the pointer while dragging. */
	renderOverlay: (item: T) => React.ReactNode;
	disabled?: boolean;
}

const getItemId = (item: ItemType) => item.id;
const getItemName = (item: ItemType) => item.name;

/**
 * Press-and-hold drag-and-drop list of item cards. Items are grouped into
 * their sections (favorites, then the rest) and only move inside their own
 * section: dragging past the edge holds the item at that section's edge.
 */
export default function SortableItemList<T extends ItemType>(props: SortableItemListProps<T>) {
	return <SortableList<T> {...props} getId={getItemId} getLabel={getItemName} getSection={itemSection} />;
}
