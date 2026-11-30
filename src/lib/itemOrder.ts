import { ItemType, ListType } from './useSupabase/types';

// A user has ONE item order (items.sort_order), not one per list or group: an
// item can be on several lists and a group merges every list shared with it,
// so every view (My Items, a list, a group) is a filtered slice of this order.
//
// Items are ranked in sections - loved, then pinned, then the rest - and by
// sort_order inside each section. Drags never cross a section; loving/pinning
// moves an item to the top of its new section.

export const SECTION_LOVED = 0;
export const SECTION_PINNED = 1;
export const SECTION_REST = 2;
export type ItemSection = typeof SECTION_LOVED | typeof SECTION_PINNED | typeof SECTION_REST;

type Orderable = Pick<ItemType, 'id' | 'sort_order' | 'pinned' | 'loved' | 'created_at'>;

export function itemSection(item: Pick<ItemType, 'pinned' | 'loved'>): ItemSection {
	if (item.loved) return SECTION_LOVED;
	if (item.pinned) return SECTION_PINNED;
	return SECTION_REST;
}

function createdTime(item: Pick<ItemType, 'created_at'>): number {
	return item.created_at ? new Date(item.created_at).getTime() : 0;
}

function compareIds(a: Orderable, b: Orderable): number {
	return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** Section, then custom order, then newest first. */
export function compareItems(a: Orderable, b: Orderable): number {
	return itemSection(a) - itemSection(b) || (a.sort_order ?? 0) - (b.sort_order ?? 0) || createdTime(b) - createdTime(a) || compareIds(a, b);
}

export function sortItems<T extends Orderable>(items: T[]): T[] {
	return [...items].sort(compareItems);
}

/** The whole new order, as saved by the save_item_order RPC. `ids` position = sort_order - 1. */
export interface ItemOrderUpdate {
	ids: string[];
	pinned: string[];
	loved: string[];
}

function toUpdate(ordered: Orderable[]): ItemOrderUpdate {
	return {
		ids: ordered.map((i) => i.id),
		pinned: ordered.filter((i) => i.pinned).map((i) => i.id),
		loved: ordered.filter((i) => i.loved).map((i) => i.id),
	};
}

/** Applies an update to cached items the same way the RPC does (positions start at 1). */
export function applyItemOrder<T extends ItemType>(items: T[], update: ItemOrderUpdate): T[] {
	const position = new Map(update.ids.map((id, index) => [id, index + 1]));
	const pinned = new Set(update.pinned);
	const loved = new Set(update.loved);

	return items.map((item) =>
		position.has(item.id) ? { ...item, sort_order: position.get(item.id), pinned: pinned.has(item.id), loved: loved.has(item.id) } : item
	);
}

/**
 * Moves `activeId` to where `overId` is in a filtered view (`visibleIds`, in
 * displayed order) and returns the user's whole new order. `allItems` is every
 * item of the user, hidden ones included (archived, trashed, on other lists):
 * the moved item is placed next to its new visible neighbour, so everything
 * hidden keeps its relative position. Returns null when nothing changes.
 */
export function moveItem(allItems: ItemType[], visibleIds: string[], activeId: string, overId: string): ItemOrderUpdate | null {
	const from = visibleIds.indexOf(activeId);
	const to = visibleIds.indexOf(overId);
	if (from === -1 || to === -1 || from === to) return null;

	const byId = new Map(allItems.map((i) => [i.id, i]));
	const active = byId.get(activeId);
	const over = byId.get(overId);
	if (!active || !over) return null;

	const section = itemSection(active);
	if (itemSection(over) !== section) return null;

	const moved = [...visibleIds];
	moved.splice(to, 0, ...moved.splice(from, 1));

	const inSection = (id: string) => {
		const item = byId.get(id);
		return !!item && itemSection(item) === section;
	};
	const index = moved.indexOf(activeId);
	const next = moved.slice(index + 1).find(inSection);
	const prev = moved.slice(0, index).reverse().find(inSection);

	const ordered = sortItems(allItems).filter((i) => i.id !== activeId);
	let insertAt: number;
	if (next) insertAt = ordered.findIndex((i) => i.id === next);
	else if (prev) insertAt = ordered.findIndex((i) => i.id === prev) + 1;
	else return null;
	if (insertAt < 0) return null;

	ordered.splice(insertAt, 0, active);
	return toUpdate(ordered);
}

/** Loves/pins (or un-) an item and moves it to the top of the section it lands in. */
export function setItemFlag(allItems: ItemType[], id: string, flag: 'loved' | 'pinned', value: boolean): ItemOrderUpdate | null {
	const item = allItems.find((i) => i.id === id);
	if (!item) return null;

	const updated = { ...item, [flag]: value };
	const ordered = sortItems(allItems.filter((i) => i.id !== id));
	const section = itemSection(updated);

	let insertAt = ordered.findIndex((i) => itemSection(i) >= section);
	if (insertAt === -1) insertAt = ordered.length;
	ordered.splice(insertAt, 0, updated);

	return toUpdate(ordered);
}

export type ItemSortMode = 'date' | 'name';

const nameCollator = new Intl.Collator(undefined, { sensitivity: 'base', numeric: true });

/** Rewrites the order inside each section by date added (newest first) or name (A-Z). */
export function sortAllBy(allItems: ItemType[], mode: ItemSortMode): ItemOrderUpdate {
	const byDate = (a: ItemType, b: ItemType) => createdTime(b) - createdTime(a);
	const byName = (a: ItemType, b: ItemType) => nameCollator.compare(a.name.trim(), b.name.trim());

	const ordered = [...allItems].sort(
		(a, b) => itemSection(a) - itemSection(b) || (mode === 'name' ? byName(a, b) || byDate(a, b) : byDate(a, b)) || compareIds(a, b)
	);

	return toUpdate(ordered);
}

/** The owner's non-child lists that are shared with a group. */
export function getGroupSharedLists(lists: ListType[], groupId: string): ListType[] {
	return lists.filter((l) => !l.child_list && l.groups?.some((g) => g.id === groupId));
}

/**
 * The owner's items that members of a group can see. Mirrors useGetMemberItems:
 * a child list shows its own items; otherwise items on any non-child list
 * shared with the group, or every item when lists are turned off.
 */
export function getGroupVisibleItems<T extends ItemType>(items: T[], lists: ListType[], groupId: string, enableLists: boolean, childListId?: string): T[] {
	const active = items.filter((i) => !i.archived && !i.deleted && !i.shopping_item);

	if (childListId) return active.filter((i) => i.lists?.some((l) => l.list_id === childListId));
	if (!enableLists) return active;

	const shared = new Set(getGroupSharedLists(lists, groupId).map((l) => l.id));
	return active.filter((i) => i.lists?.some((l) => shared.has(l.list_id)));
}
