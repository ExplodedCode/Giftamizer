import React from 'react';

import {
	Announcements,
	closestCenter,
	CollisionDetection,
	DndContext,
	DragOverlay,
	MeasuringStrategy,
	MouseSensor,
	TouchSensor,
	UniqueIdentifier,
	useSensor,
	useSensors,
} from '@dnd-kit/core';
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { CSS } from '@dnd-kit/utilities';
import { useQueryClient } from '@tanstack/react-query';

import { ITEMS_QUERY_KEY, useSaveItemOrder } from '../lib/useSupabase';
import { ItemType } from '../lib/useSupabase/types';
import { ItemSection, itemSection, moveItem } from '../lib/itemOrder';
import { useSnackbar } from '../lib/snackbar';
import { cn } from '../lib/utils';

/** How long an item must be pressed (mouse or touch) before it lifts. Moving first scrolls/clicks as normal. */
const HOLD_DELAY_MS = 250;

/** The click that follows a drop must not open the item's edit dialog. Touch clicks can arrive a little late. */
export const SUPPRESS_CLICK_MS = 400;

/** Put on any element inside an item that must never start a drag (e.g. the card menu, which opens on press). */
export const NO_DRAG_ATTR = 'data-no-drag';

/** Press-and-hold activation for mouse and touch: moving before the hold delay scrolls or clicks as normal. */
export function useHoldToDragSensors() {
	return useSensors(
		useSensor(MouseSensor, { activationConstraint: { delay: HOLD_DELAY_MS, tolerance: 5 } }),
		useSensor(TouchSensor, { activationConstraint: { delay: HOLD_DELAY_MS, tolerance: 8 } })
	);
}

/**
 * Wraps a sortable's listeners so only presses that physically start inside
 * the element (and not on a NO_DRAG_ATTR child) can start a drag. React events
 * bubble through portals, so without this holding the mouse down inside a
 * dialog opened from the element would pick the element up.
 */
export function useGuardedListeners(listeners: ReturnType<typeof useSortable>['listeners']) {
	return React.useMemo(() => {
		if (!listeners) return undefined;
		return Object.fromEntries(
			Object.entries(listeners).map(([name, handler]) => [
				name,
				(event: React.SyntheticEvent) => {
					const target = event.target as Element;
					if (!(event.currentTarget as Node).contains(target)) return;
					if (target.closest?.(`[${NO_DRAG_ATTR}]`)) return;
					handler(event);
				},
			])
		);
	}, [listeners]);
}

/** Long-press on touch must lift the item, not open Android's context menu. Desktop right-click is untouched. */
export function preventTouchContextMenu(e: React.MouseEvent) {
	if ((e.nativeEvent as PointerEvent).pointerType === 'touch') e.preventDefault();
}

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
	className?: string;
}

/**
 * Press-and-hold drag-and-drop list of item cards. Items are grouped into
 * their sections (favorites, then the rest) and only move inside their own
 * section: dragging past the edge holds the item at that section's edge.
 * The window auto-scrolls when dragging near the top or bottom.
 */
export default function SortableItemList<T extends ItemType>({ items, onMove, renderItem, renderOverlay, disabled, className }: SortableItemListProps<T>) {
	const sensors = useHoldToDragSensors();

	const [activeId, setActiveId] = React.useState<string | null>(null);
	const suppressClickUntil = React.useRef(0);

	// The dropped order, shown from the very render that ends the drag. The
	// saved order only reaches `items` a moment later (the optimistic cache
	// update is async), and without this the card would slide back to its old
	// slot first and then jump to the new one. Cleared once `items` changes.
	const [pendingOrder, setPendingOrder] = React.useState<string[] | null>(null);
	React.useEffect(() => {
		setPendingOrder(null);
	}, [items]);

	const orderedItems = React.useMemo(() => {
		if (!pendingOrder) return items;
		const byId = new Map(items.map((item) => [item.id, item]));
		const ordered = pendingOrder.map((id) => byId.get(id)).filter((item): item is T => !!item);
		return ordered.length === items.length ? ordered : items;
	}, [items, pendingOrder]);

	const sectionById = React.useMemo(() => new Map(orderedItems.map((item) => [item.id, itemSection(item)])), [orderedItems]);

	const sections = React.useMemo(() => {
		const grouped = new Map<ItemSection, { item: T; index: number }[]>();
		orderedItems.forEach((item, index) => {
			const section = itemSection(item);
			grouped.set(section, [...(grouped.get(section) ?? []), { item, index }]);
		});
		return [...grouped.entries()].sort(([a], [b]) => a - b);
	}, [orderedItems]);

	// Only items in the dragged item's own section are drop targets.
	const collisionDetection: CollisionDetection = React.useCallback(
		(args) => {
			const section = sectionById.get(String(args.active.id));
			return closestCenter({
				...args,
				droppableContainers: args.droppableContainers.filter((container) => sectionById.get(String(container.id)) === section),
			});
		},
		[sectionById]
	);

	const nameOf = React.useCallback((id: UniqueIdentifier) => orderedItems.find((i) => i.id === String(id))?.name ?? 'item', [orderedItems]);
	const announcements: Announcements = React.useMemo(
		() => ({
			onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}.`,
			onDragOver: ({ active, over }) => (over ? `${nameOf(active.id)} moved to ${nameOf(over.id)}'s position.` : `${nameOf(active.id)} is not over a position.`),
			onDragEnd: ({ active, over }) => (over ? `${nameOf(active.id)} dropped at ${nameOf(over.id)}'s position.` : `${nameOf(active.id)} dropped.`),
			onDragCancel: ({ active }) => `Moving ${nameOf(active.id)} was cancelled.`,
		}),
		[nameOf]
	);

	const endDrag = () => {
		setActiveId(null);
		suppressClickUntil.current = Date.now() + SUPPRESS_CLICK_MS;
	};

	const activeItem = activeId ? orderedItems.find((i) => i.id === activeId) : undefined;

	return (
		<DndContext
			sensors={sensors}
			collisionDetection={collisionDetection}
			modifiers={[restrictToVerticalAxis]}
			measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
			autoScroll={{ threshold: { x: 0, y: 0.2 }, acceleration: 15 }}
			accessibility={{
				announcements,
				screenReaderInstructions: { draggable: 'Press and hold an item, then drag it to change its position.' },
			}}
			onDragStart={({ active }) => {
				setActiveId(String(active.id));
				navigator.vibrate?.(15);
			}}
			onDragEnd={({ active, over }) => {
				if (over && active.id !== over.id) {
					const ids = orderedItems.map((i) => i.id);
					const from = ids.indexOf(String(active.id));
					const to = ids.indexOf(String(over.id));
					// Same render as the drop, so the ghost animates into the new slot.
					if (from !== -1 && to !== -1) setPendingOrder(arrayMove(ids, from, to));
					onMove(String(active.id), String(over.id));
				}
				endDrag();
			}}
			onDragCancel={endDrag}
		>
			<div
				className={cn('flex flex-col gap-3', className)}
				onClickCapture={(e) => {
					if (activeId || Date.now() < suppressClickUntil.current) {
						e.preventDefault();
						e.stopPropagation();
					}
				}}
			>
				{sections.map(([section, entries]) => (
					<SortableContext key={section} id={`item-section-${section}`} items={entries.map(({ item }) => item.id)} strategy={verticalListSortingStrategy} disabled={disabled}>
						{entries.map(({ item, index }) => (
							<SortableItemRow key={item.id} id={item.id} section={section} disabled={disabled}>
								{renderItem(item, index)}
							</SortableItemRow>
						))}
					</SortableContext>
				))}
			</div>

			<DragOverlay>{activeItem ? <div className='cursor-grabbing'>{renderOverlay(activeItem)}</div> : null}</DragOverlay>
		</DndContext>
	);
}

interface SortableItemRowProps {
	id: string;
	section: ItemSection;
	disabled?: boolean;
	children: React.ReactNode;
}
function SortableItemRow({ id, section, disabled, children }: SortableItemRowProps) {
	const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id, data: { section }, disabled });

	// The card renders its edit dialog, image lightbox and menu through portals.
	const guardedListeners = useGuardedListeners(listeners);

	return (
		<div
			ref={setNodeRef}
			style={{ transform: CSS.Translate.toString(transform), transition }}
			// touch-manipulation: swipes still scroll before the hold delay. No text
			// selection, iOS callout or Android long-press menu while holding.
			className='relative touch-manipulation select-none [-webkit-touch-callout:none]'
			onContextMenu={preventTouchContextMenu}
			{...guardedListeners}
		>
			<div className={cn('transition-opacity', isDragging && 'opacity-40')}>{children}</div>
			{isDragging && <div aria-hidden className='pointer-events-none absolute inset-0 rounded-xl border-2 border-dashed border-primary/60' />}
		</div>
	);
}
