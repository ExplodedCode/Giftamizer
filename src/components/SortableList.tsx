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
import { arrayMove, rectSortingStrategy, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { restrictToVerticalAxis } from '@dnd-kit/modifiers';
import { CSS } from '@dnd-kit/utilities';

import { cn } from '../lib/utils';
import { buzz } from '../lib/haptics';

/** How long an item must be pressed (mouse or touch) before it lifts. Moving first scrolls/clicks as normal. */
const HOLD_DELAY_MS = 250;

/** The click that follows a drop must not open whatever the item opens on click. Touch clicks can arrive a little late. */
export const SUPPRESS_CLICK_MS = 400;

/** Put on any element inside an item that must never start a drag (e.g. a menu, which opens on press). */
export const NO_DRAG_ATTR = 'data-no-drag';

/** Spread onto an element to set NO_DRAG_ATTR on it. */
export const noDragProps = { [NO_DRAG_ATTR]: '' } as Record<string, string>;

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

/** The lifted look of the ghost that follows the pointer. */
export const DRAG_OVERLAY_CLASS = 'cursor-grabbing rounded-xl shadow-2xl ring-2 ring-primary/40 scale-[1.02]';

/**
 * Turns a drop in a filtered view into a whole new order. `allIds` is the full
 * order (hidden rows included), `visibleIds` the rows shown, in display order.
 * The moved row is placed next to its new visible neighbour, so hidden rows
 * keep their relative position. Returns null when nothing changes.
 */
export function moveInOrder(allIds: string[], visibleIds: string[], activeId: string, overId: string): string[] | null {
	const from = visibleIds.indexOf(activeId);
	const to = visibleIds.indexOf(overId);
	if (from === -1 || to === -1 || from === to) return null;

	const moved = arrayMove(visibleIds, from, to);
	const index = moved.indexOf(activeId);
	const next = moved[index + 1];
	const prev = moved[index - 1];

	const ordered = allIds.filter((id) => id !== activeId);
	let insertAt: number;
	if (next !== undefined) insertAt = ordered.indexOf(next);
	else if (prev !== undefined) insertAt = ordered.indexOf(prev) + 1;
	else return null;
	if (insertAt < 0) return null;

	ordered.splice(insertAt, 0, activeId);
	return ordered;
}

export interface SortableListProps<T> {
	/** The visible rows, in display order. */
	items: T[];
	getId: (item: T) => string;
	/** Read out to screen readers ("Picked up …"). */
	getLabel: (item: T) => string;
	/** Rows only move inside their own section (lowest section first). Default: one section. */
	getSection?: (item: T) => number;
	/** Called on drop; save the new order. */
	onMove: (activeId: string, overId: string) => void;
	renderItem: (item: T, index: number) => React.ReactNode;
	/** The ghost that follows the pointer while dragging. */
	renderOverlay: (item: T) => React.ReactNode;
	/** 'list' is a vertical stack; 'grid' is any wrapping layout (rows move in both directions). */
	layout?: 'list' | 'grid';
	disabled?: boolean;
	/** Classes of the container; default is a vertical stack with gaps. */
	className?: string;
	/** Classes of each row's wrapper, e.g. a width for grid tiles. */
	itemClassName?: string;
	/** Rounding of the dashed placeholder left behind while dragging. */
	placeholderClassName?: string;
}

/**
 * Press-and-hold drag-and-drop list (items, lists, groups). A quick click or
 * tap does whatever the row does on click; holding lifts a ghost of the row,
 * the others make room, and the window auto-scrolls near the top or bottom.
 */
export default function SortableList<T>({
	items,
	getId,
	getLabel,
	getSection,
	onMove,
	renderItem,
	renderOverlay,
	layout = 'list',
	disabled,
	className,
	itemClassName,
	placeholderClassName = 'rounded-xl',
}: SortableListProps<T>) {
	const sensors = useHoldToDragSensors();

	const [activeId, setActiveId] = React.useState<string | null>(null);
	const suppressClickUntil = React.useRef(0);

	// The dropped order, shown from the very render that ends the drag. The
	// saved order only reaches `items` a moment later (the optimistic cache
	// update is async), and without this the row would slide back to its old
	// slot first and then jump to the new one. Cleared once `items` changes.
	const [pendingOrder, setPendingOrder] = React.useState<string[] | null>(null);
	React.useEffect(() => {
		setPendingOrder(null);
	}, [items]);

	const orderedItems = React.useMemo(() => {
		if (!pendingOrder) return items;
		const byId = new Map(items.map((item) => [getId(item), item]));
		const ordered = pendingOrder.map((id) => byId.get(id)).filter((item): item is T => item !== undefined);
		return ordered.length === items.length ? ordered : items;
	}, [items, pendingOrder, getId]);

	const sectionOf = React.useCallback((item: T) => (getSection ? getSection(item) : 0), [getSection]);
	const sectionById = React.useMemo(() => new Map(orderedItems.map((item) => [getId(item), sectionOf(item)])), [orderedItems, getId, sectionOf]);

	const sections = React.useMemo(() => {
		const grouped = new Map<number, { item: T; index: number }[]>();
		orderedItems.forEach((item, index) => {
			const section = sectionOf(item);
			grouped.set(section, [...(grouped.get(section) ?? []), { item, index }]);
		});
		return [...grouped.entries()].sort(([a], [b]) => a - b);
	}, [orderedItems, sectionOf]);

	// Only rows in the dragged row's own section are drop targets.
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

	const nameOf = React.useCallback(
		(id: UniqueIdentifier) => {
			const item = orderedItems.find((i) => getId(i) === String(id));
			return item ? getLabel(item) : 'item';
		},
		[orderedItems, getId, getLabel]
	);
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

	const activeItem = activeId ? orderedItems.find((i) => getId(i) === activeId) : undefined;

	return (
		<DndContext
			sensors={sensors}
			collisionDetection={collisionDetection}
			modifiers={layout === 'list' ? [restrictToVerticalAxis] : []}
			measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
			autoScroll={{ threshold: { x: 0, y: 0.2 }, acceleration: 15 }}
			accessibility={{
				announcements,
				screenReaderInstructions: { draggable: 'Press and hold, then drag to change the position.' },
			}}
			onDragStart={({ active }) => {
				setActiveId(String(active.id));
				buzz();
			}}
			onDragEnd={({ active, over }) => {
				if (over && active.id !== over.id) {
					const ids = orderedItems.map(getId);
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
				className={className ?? 'flex flex-col gap-3'}
				onClickCapture={(e) => {
					if (activeId || Date.now() < suppressClickUntil.current) {
						e.preventDefault();
						e.stopPropagation();
					}
				}}
			>
				{sections.map(([section, entries]) => (
					<SortableContext
						key={section}
						id={`sortable-section-${section}`}
						items={entries.map(({ item }) => getId(item))}
						strategy={layout === 'list' ? verticalListSortingStrategy : rectSortingStrategy}
						disabled={disabled}
					>
						{entries.map(({ item, index }) => (
							<SortableRow key={getId(item)} id={getId(item)} section={section} disabled={disabled} className={itemClassName} placeholderClassName={placeholderClassName}>
								{renderItem(item, index)}
							</SortableRow>
						))}
					</SortableContext>
				))}
			</div>

			<DragOverlay>{activeItem !== undefined ? <div className='cursor-grabbing'>{renderOverlay(activeItem)}</div> : null}</DragOverlay>
		</DndContext>
	);
}

interface SortableRowProps {
	id: string;
	section: number;
	disabled?: boolean;
	className?: string;
	placeholderClassName: string;
	children: React.ReactNode;
}
function SortableRow({ id, section, disabled, className, placeholderClassName, children }: SortableRowProps) {
	const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id, data: { section }, disabled });
	// Rows render dialogs and menus through portals.
	const guardedListeners = useGuardedListeners(listeners);

	return (
		<div
			ref={setNodeRef}
			style={{ transform: CSS.Translate.toString(transform), transition }}
			// touch-manipulation: swipes still scroll before the hold delay. No text
			// selection, iOS callout or Android long-press menu while holding.
			className={cn('relative touch-manipulation select-none [-webkit-touch-callout:none]', className)}
			onContextMenu={preventTouchContextMenu}
			{...guardedListeners}
		>
			<div className={cn('transition-opacity', isDragging && 'opacity-40')}>{children}</div>
			{isDragging && <div aria-hidden className={cn('pointer-events-none absolute inset-0 border-2 border-dashed border-primary/60', placeholderClassName)} />}
		</div>
	);
}
