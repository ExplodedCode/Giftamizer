// Every write in the demo goes through these three functions, which also play the part of the
// database triggers the app relies on (Giftamizer-Supabase volumes/db/giftamizer):
// defaults, updated_at, item link domains, sort order, the owner's membership of a new group,
// ON DELETE CASCADE, and pictures removed along with what they belong to.
import { randomId } from '../utils';
import { ExtractDomain } from '../useSupabase/hooks';
import type { DemoDB, Row } from './db';
import { HAS_UPDATED_AT, primaryKey, RELATIONS, matchesParent } from './schema';

export interface DemoContext {
	db: DemoDB;
	userId: string;
}

export class DemoWriteError extends Error {
	constructor(
		message: string,
		readonly code: string,
		readonly status = 400,
		readonly details: string | null = null
	) {
		super(message);
	}
}

const now = () => new Date().toISOString();
const uuid = () => randomId();

/** Link domains as get_link_domains() stores them (0005-items.sql). */
function linkDomains(links: unknown): string[] | null {
	if (!Array.isArray(links) || links.length === 0) return null;
	return links.map((link) => {
		try {
			return ExtractDomain(String(link));
		} catch {
			return String(link);
		}
	});
}

const minOf = (rows: Row[], column: string) => rows.reduce<number | null>((min, row) => (typeof row[column] === 'number' && (min === null || row[column] < min) ? row[column] : min), null);
const maxOf = (rows: Row[], column: string) => rows.reduce<number | null>((max, row) => (typeof row[column] === 'number' && (max === null || row[column] > max) ? row[column] : max), null);

/** Column defaults and BEFORE INSERT triggers. */
function withDefaults(ctx: DemoContext, table: string, input: Row): Row {
	const { db, userId } = ctx;
	const timestamp = now();

	switch (table) {
		case 'items': {
			const owner = input.user_id ?? userId;
			return {
				id: uuid(),
				description: null,
				links: null,
				custom_fields: null,
				image_token: null,
				shopping_item: null,
				favorite: false,
				...input,
				user_id: owner,
				archived: input.archived ?? false,
				deleted: input.deleted ?? false,
				domains: linkDomains(input.links),
				created_at: input.created_at ?? timestamp,
				updated_at: input.updated_at ?? timestamp,
				// set_item_sort_order (0019): new items go above everything the owner has
				sort_order:
					(minOf(
						db.table('items').filter((i) => i.user_id === owner),
						'sort_order'
					) ?? 1) - 1,
			};
		}
		case 'lists': {
			const owner = input.user_id ?? userId;
			return {
				id: uuid(),
				child_list: false,
				bio: null,
				avatar_token: null,
				pinned: true,
				...input,
				user_id: owner,
				created_at: input.created_at ?? timestamp,
				updated_at: input.updated_at ?? timestamp,
				// set_list_sort_order (0021): to the bottom
				sort_order:
					(maxOf(
						db.table('lists').filter((l) => l.user_id === owner),
						'sort_order'
					) ?? 0) + 1,
			};
		}
		case 'groups':
			return {
				id: uuid(),
				image_token: null,
				secret_santa: { status: 'init' },
				invite_link: true,
				...input,
				created_at: input.created_at ?? timestamp,
				updated_at: input.updated_at ?? timestamp,
			};
		case 'group_members':
			return {
				owner: false,
				invite: true,
				pinned: true,
				...input,
				created_at: input.created_at ?? timestamp,
				updated_at: input.updated_at ?? timestamp,
				// set_group_member_sort_order (0021): to the bottom of that member's order
				sort_order:
					(maxOf(
						db.table('group_members').filter((m) => m.user_id === input.user_id),
						'sort_order'
					) ?? 0) + 1,
			};
		case 'external_invites':
			return { owner: false, ...input, created_at: input.created_at ?? timestamp };
		case 'item_images':
			return { id: uuid(), position: 0, ...input, created_at: input.created_at ?? timestamp };
		case 'items_lists':
		case 'lists_groups':
			return { user_id: userId, ...input };
		case 'notifications':
			return { id: uuid(), seen: false, ...input, created_at: input.created_at ?? timestamp };
		default: {
			const row: Row = { created_at: timestamp, ...input };
			if (primaryKey(table).includes('id') && !row.id) row.id = uuid();
			return row;
		}
	}
}

function findByKey(rows: Row[], columns: string[], row: Row): Row | undefined {
	return rows.find((existing) => columns.every((column) => existing[column] === row[column]));
}

export type ConflictMode = 'error' | 'merge' | 'ignore';

/**
 * Inserts a row (or, for an upsert, merges into the row it conflicts with). Returns the stored row,
 * or null when an ignored duplicate.
 */
export function insertRow(ctx: DemoContext, table: string, input: Row, conflict: ConflictMode = 'error', onConflict?: string[]): Row | null {
	const rows = ctx.db.table(table);
	const keyColumns = onConflict ?? primaryKey(table);
	const existing = keyColumns.every((column) => input[column] !== undefined && input[column] !== null) ? findByKey(rows, keyColumns, input) : undefined;

	if (existing) {
		if (conflict === 'ignore') return null;
		if (conflict === 'merge') return updateRow(ctx, table, existing, input);
		throw new DemoWriteError(`duplicate key value violates unique constraint "${table}_pkey"`, '23505', 409, `Key (${keyColumns.join(', ')}) already exists.`);
	}

	const row = withDefaults(ctx, table, input);
	if (findByKey(rows, primaryKey(table), row)) {
		if (conflict === 'ignore') return null;
		throw new DemoWriteError(`duplicate key value violates unique constraint "${table}_pkey"`, '23505', 409);
	}
	rows.push(row);
	afterInsert(ctx, table, row);
	return row;
}

function afterInsert(ctx: DemoContext, table: string, row: Row) {
	// handle_new_group (0003): the creator joins as owner
	if (table === 'groups') {
		insertRow(ctx, 'group_members', { group_id: row.id, user_id: ctx.userId, owner: true, invite: false }, 'ignore');
	}
}

/** Applies a patch to a stored row, in place. */
export function updateRow(ctx: DemoContext, table: string, row: Row, patch: Row): Row {
	const before = { ...row };
	Object.assign(row, patch);
	if (HAS_UPDATED_AT.has(table)) row.updated_at = now();
	if (table === 'items' && 'links' in patch) row.domains = linkDomains(row.links);

	// update_item_archived_n_deleted_on_profile_update (0001): switching Archive/Trash off brings items back
	if (table === 'profiles') {
		const items = ctx.db.table('items').filter((i) => i.user_id === row.user_id);
		if (before.enable_archive && row.enable_archive === false) items.forEach((i) => i.archived && updateRow(ctx, 'items', i, { archived: false }));
		if (before.enable_trash && row.enable_trash === false) items.forEach((i) => i.deleted && updateRow(ctx, 'items', i, { deleted: false }));
	}
	return row;
}

/** Deletes a stored row, with ON DELETE CASCADE and the picture clean-up triggers. */
export function deleteRow(ctx: DemoContext, table: string, row: Row) {
	const rows = ctx.db.table(table);
	const index = rows.indexOf(row);
	if (index === -1) return;
	rows.splice(index, 1);

	for (const relation of RELATIONS) {
		if (relation.to !== table || !relation.cascade) continue;
		ctx.db
			.table(relation.from)
			.filter((child) => matchesParent(relation, child, row))
			.forEach((child) => deleteRow(ctx, relation.from, child));
	}

	// on_*_delete_image triggers (0010, 0014)
	const images = ctx.db.record.images;
	const dropImages = (prefix: string) => Object.keys(images).forEach((key) => (key === prefix || key.startsWith(`${prefix}/`)) && delete images[key]);
	if (table === 'items') dropImages(`items/${row.id}`);
	if (table === 'item_images') dropImages(`items/${row.item_id}/${row.id}`);
	if (table === 'lists') dropImages(`lists/${row.id}`);
	if (table === 'groups') dropImages(`groups/${row.id}`);
}
