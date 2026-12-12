// Brings what a visitor made in the demo into their new account: their own items, lists and
// groups (with pictures) and the settings they changed. Nothing the demo started with is copied,
// and nothing that points at a sample person (claims, invites, shopping items for them).
//
// Rows keep their demo UUIDs, so running it again after a failure skips what's already there
// (a unique violation counts as done) and carries on with the rest.
import type { SupabaseClient } from '@supabase/supabase-js';

import { errorMessage } from '../contentFilter';
import type { DemoRecord, Row } from './db';
import { rowKey } from './schema';

/** Profile columns a visitor can change that are worth keeping. The name goes to the sign-up form instead. */
const PROFILE_FIELDS = ['bio', 'enable_lists', 'enable_archive', 'enable_trash', 'enable_snowfall', 'enable_feed', 'feed_hidden', 'feed_notify', 'home', 'email_promotional', 'email_invites', 'tour'];

export interface ImportPlan {
	profile: Row;
	avatar?: Blob;
	groups: { row: Row; image?: Blob }[];
	lists: { row: Row; image?: Blob }[];
	listGroups: Row[];
	items: { row: Row; images: { row: Row; file: Blob }[]; lists: string[] }[];
	/** The visitor's list and item order, to restore after inserting. */
	listOrder: string[];
	itemOrder: string[];
	favorites: string[];
}

export interface ImportSummary {
	items: number;
	lists: number;
	groups: number;
	profile: boolean;
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

export function planImport(record: DemoRecord): ImportPlan {
	const me = record.userId;
	const seeded = Object.fromEntries(Object.entries(record.seeded).map(([table, keys]) => [table, new Set(keys)]));
	const isSeeded = (table: string, row: Row) => seeded[table]?.has(rowKey(table, row)) ?? false;
	const rows = (table: string) => record.tables[table] ?? [];
	const blob = (key: string) => {
		const value = record.images[key];
		return value instanceof Blob ? value : undefined;
	};

	const groups = rows('groups')
		.filter((g) => !isSeeded('groups', g) && rows('group_members').some((m) => m.group_id === g.id && m.user_id === me && m.owner))
		.map((row) => ({ row, image: row.image_token ? blob(`groups/${row.id}`) : undefined }));
	const groupIds = new Set(groups.map((g) => g.row.id));

	const myLists = rows('lists').filter((l) => l.user_id === me);
	const lists = myLists.filter((l) => l.id !== 'default' && !isSeeded('lists', l)).map((row) => ({ row, image: row.avatar_token ? blob(`lists/${row.id}`) : undefined }));
	const listIds = new Set(['default', ...lists.map((l) => l.row.id)]);

	const listGroups = rows('lists_groups').filter((lg) => lg.user_id === me && listIds.has(lg.list_id) && groupIds.has(lg.group_id));

	const ownItems = rows('items')
		.filter((i) => i.user_id === me && !isSeeded('items', i) && !i.deleted && !i.shopping_item)
		.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
	const items = ownItems.map((row) => ({
		row,
		images: rows('item_images')
			.filter((img) => img.item_id === row.id)
			.sort((a, b) => a.position - b.position)
			.flatMap((img) => {
				const file = blob(`items/${row.id}/${img.id}`);
				return file ? [{ row: img, file }] : [];
			}),
		lists: rows('items_lists')
			.filter((il) => il.item_id === row.id && il.user_id === me && listIds.has(il.list_id))
			.map((il) => il.list_id),
	}));

	const current = rows('profiles').find((p) => p.user_id === me) ?? {};
	const seed = record.seedProfile;
	const profile: Row = {};
	PROFILE_FIELDS.forEach((field) => {
		if (!same(current[field], seed[field])) profile[field] = current[field];
	});
	// a start page inside a sample group or list doesn't exist in the new account
	if (typeof profile.home === 'string') {
		const [, section, id] = profile.home.split('/');
		if (id && !(section === 'groups' ? groupIds : listIds).has(id)) delete profile.home;
	}
	const avatar = current.avatar_token && current.avatar_token !== -1 && !same(current.avatar_token, seed.avatar_token) ? blob(`avatars/${me}`) : undefined;

	return {
		profile,
		avatar,
		groups,
		lists,
		listGroups,
		items,
		listOrder: myLists
			.filter((l) => listIds.has(l.id))
			.sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
			.map((l) => l.id),
		itemOrder: ownItems.map((i) => i.id),
		favorites: ownItems.filter((i) => i.favorite).map((i) => i.id),
	};
}

export function summarizeImport(plan: ImportPlan): ImportSummary {
	return { items: plan.items.length, lists: plan.lists.length, groups: plan.groups.length, profile: Object.keys(plan.profile).length > 0 || !!plan.avatar };
}

export const isEmptyImport = (summary: ImportSummary) => !summary.items && !summary.lists && !summary.groups && !summary.profile;

/** The name the visitor gave the demo account, if they changed it. Pre-fills the sign-up form. */
export function changedName(record: DemoRecord): { first_name: string; last_name: string } | null {
	const current = (record.tables.profiles ?? []).find((p) => p.user_id === record.userId);
	if (!current || (current.first_name === record.seedProfile.first_name && current.last_name === record.seedProfile.last_name)) return null;
	return { first_name: current.first_name ?? '', last_name: current.last_name ?? '' };
}

type Result = { error: { code?: string; message?: string } | null };

/** Runs the import as the newly signed-in user. Returns a line for each thing that couldn't be added. */
export async function runImport(client: SupabaseClient, userId: string, plan: ImportPlan): Promise<string[]> {
	const failures: string[] = [];

	/** Runs one write; false (and a note) when it failed. A row that's already there counts as done. */
	const step = async (label: string, work: () => PromiseLike<Result>) => {
		try {
			const { error } = await work();
			if (error && error.code !== '23505') throw error;
			return true;
		} catch (error) {
			failures.push(`${label}: ${errorMessage(error)}`);
			return false;
		}
	};
	const upload = (bucket: string, path: string, file: Blob) => client.storage.from(bucket).upload(path, file, { upsert: true, cacheControl: '3600', contentType: file.type || 'image/jpeg' }) as PromiseLike<Result>;

	// Profile and settings
	if (Object.keys(plan.profile).length > 0) await step('Your settings', () => client.from('profiles').update(plan.profile).eq('user_id', userId));
	if (plan.avatar && (await step('Your photo', () => upload('avatars', userId, plan.avatar!)))) {
		await step('Your photo', () => client.from('profiles').update({ avatar_token: Date.now() }).eq('user_id', userId));
	}

	// Groups: the insert trigger makes the new account the owner
	for (const { row, image } of plan.groups) {
		const label = `Group “${row.name}”`;
		const added = await step(label, () => client.from('groups').insert({ id: row.id, name: row.name, invite_link: row.invite_link, image_token: image ? Date.now() : null }));
		if (added && image) await step(label, () => upload('groups', row.id, image));
	}

	// Lists
	for (const { row, image } of plan.lists) {
		const label = `List “${row.name}”`;
		const added = await step(label, () =>
			client.from('lists').insert({ id: row.id, user_id: userId, name: row.name, child_list: row.child_list, bio: row.bio, pinned: row.pinned, avatar_token: image ? Date.now() : null })
		);
		if (added && image) await step(label, () => upload('lists', row.id, image));
	}
	for (const link of plan.listGroups) {
		await step('Sharing a list', () => client.from('lists_groups').insert({ list_id: link.list_id, group_id: link.group_id, user_id: userId }));
	}

	// Items, then their photos (storage checks the item is yours) and lists
	const addedItems: string[] = [];
	for (const { row, images, lists } of plan.items) {
		const label = `Item “${row.name}”`;
		const added = await step(label, () =>
			client.from('items').insert({ id: row.id, user_id: userId, name: row.name, description: row.description, links: row.links, custom_fields: row.custom_fields, archived: !!row.archived })
		);
		if (!added) continue;
		addedItems.push(row.id);
		for (const image of images) {
			if (await step(label, () => upload('items', `${row.id}/${image.row.id}`, image.file))) {
				await step(label, () => client.from('item_images').insert({ id: image.row.id, item_id: row.id, user_id: userId, position: image.row.position }));
			}
		}
		for (const listId of lists) {
			await step(label, () => client.from('items_lists').insert({ item_id: row.id, list_id: listId, user_id: userId }));
		}
	}

	// The order they had
	if (addedItems.length > 0) {
		await step('Item order', () =>
			client.rpc('save_item_order', { _item_ids: plan.itemOrder.filter((id) => addedItems.includes(id)), _favorite_ids: plan.favorites.filter((id) => addedItems.includes(id)) })
		);
	}
	if (plan.lists.length > 0) await step('List order', () => client.rpc('save_list_order', { _list_ids: plan.listOrder }));

	return failures;
}
