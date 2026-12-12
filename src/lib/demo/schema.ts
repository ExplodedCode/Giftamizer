// The parts of the Giftamizer schema (Giftamizer-Supabase volumes/db/giftamizer) the demo needs:
// primary keys, and the foreign keys PostgREST uses to embed one table in another.
import type { Row } from './db';

export const PRIMARY_KEYS: Record<string, string[]> = {
	profiles: ['user_id'],
	user_roles: ['user_id'],
	system: ['id'],
	notifications: ['id'],
	groups: ['id'],
	group_members: ['group_id', 'user_id'],
	external_invites: ['group_id', 'email'],
	items: ['id'],
	item_images: ['id'],
	items_status: ['item_id'],
	lists: ['id', 'user_id'],
	items_lists: ['item_id', 'list_id', 'user_id'],
	lists_groups: ['list_id', 'group_id', 'user_id'],
	user_blocks: ['blocker_id', 'blocked_id'],
	content_reports: ['id'],
	data_exports: ['id'],
	activity: ['id'],
};

/** Tables with a moddatetime `updated_at` trigger. */
export const HAS_UPDATED_AT = new Set(['profiles', 'groups', 'group_members', 'items', 'lists']);

export function primaryKey(table: string): string[] {
	return PRIMARY_KEYS[table] ?? ['id'];
}

/** A row's primary key as one string. */
export function rowKey(table: string, row: Row): string {
	return primaryKey(table)
		.map((column) => String(row[column]))
		.join('|');
}

export interface Relation {
	/** The constraint name, usable as an embed hint (`profiles!items_user_id_fkey`). */
	name: string;
	/** The table holding the foreign key. */
	from: string;
	fromColumns: string[];
	to: string;
	toColumns: string[];
	/** ON DELETE CASCADE */
	cascade: boolean;
}

const rel = (name: string, from: string, fromColumns: string[], to: string, toColumns: string[], cascade = true): Relation => ({ name, from, fromColumns, to, toColumns, cascade });

export const RELATIONS: Relation[] = [
	rel('items_user_id_fkey', 'items', ['user_id'], 'profiles', ['user_id']),
	rel('items_shopping_item_fkey', 'items', ['shopping_item'], 'profiles', ['user_id'], false),
	rel('item_images_item_id_fkey', 'item_images', ['item_id'], 'items', ['id']),
	rel('items_status_item_id_fkey', 'items_status', ['item_id'], 'items', ['id']),
	rel('items_status_user_id_fkey', 'items_status', ['user_id'], 'profiles', ['user_id']),
	rel('items_lists_item_id_fkey', 'items_lists', ['item_id'], 'items', ['id']),
	rel('items_lists_list_id_user_id_fkey', 'items_lists', ['list_id', 'user_id'], 'lists', ['id', 'user_id']),
	rel('lists_user_id_fkey', 'lists', ['user_id'], 'profiles', ['user_id']),
	rel('lists_groups_list_id_user_id_fkey', 'lists_groups', ['list_id', 'user_id'], 'lists', ['id', 'user_id']),
	rel('lists_groups_group_id_fkey', 'lists_groups', ['group_id'], 'groups', ['id']),
	rel('group_members_group_id_fkey', 'group_members', ['group_id'], 'groups', ['id']),
	rel('group_members_user_id_fkey', 'group_members', ['user_id'], 'profiles', ['user_id']),
	rel('external_invites_group_id_fkey', 'external_invites', ['group_id'], 'groups', ['id']),
	rel('user_roles_user_id_fkey', 'user_roles', ['user_id'], 'profiles', ['user_id']),
	rel('system_updated_by_fkey', 'system', ['updated_by'], 'profiles', ['user_id'], false),
	rel('user_blocks_blocker_id_fkey', 'user_blocks', ['blocker_id'], 'profiles', ['user_id']),
	rel('user_blocks_blocked_id_fkey', 'user_blocks', ['blocked_id'], 'profiles', ['user_id']),
	rel('notifications_user_id_fkey', 'notifications', ['user_id'], 'profiles', ['user_id']),
	rel('activity_item_id_fkey', 'activity', ['item_id'], 'items', ['id']),
	rel('activity_group_id_fkey', 'activity', ['group_id'], 'groups', ['id']),
];

/** True when the foreign key columns are the whole primary key of their table (a one-to-one link). */
export function isOneToOne(relation: Relation): boolean {
	const pk = primaryKey(relation.from);
	return pk.length === relation.fromColumns.length && pk.every((column) => relation.fromColumns.includes(column));
}

/** Child rows of `parent` through a relation pointing at the parent's table. */
export function matchesParent(relation: Relation, child: Row, parent: Row): boolean {
	return relation.fromColumns.every((column, i) => child[column] !== null && child[column] !== undefined && child[column] === parent[relation.toColumns[i]]);
}
