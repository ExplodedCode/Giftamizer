// The database functions the app calls with client.rpc(), reimplemented over the demo tables.
// Each mirrors its SQL in Giftamizer-Supabase volumes/db/giftamizer.
import type { Row } from './db';
import { DemoContext, DemoWriteError, insertRow, updateRow } from './mutations';
import { warnOnce } from './query';

const FEED_LIMIT_MAX = 100;

//#region Feed (0016-activity-feed.sql, 0028-ugc-safety.sql feed_events_for)

interface FeedEntry {
	activity: Row;
	category: string;
	groupIds: string[];
	claimed: boolean;
}

function categoryFor(type: string, claimed: boolean): string {
	switch (type) {
		case 'item_added':
			return 'items_new';
		case 'item_updated':
			return claimed ? 'items_claimed' : 'items_updated';
		case 'item_removed':
			return 'items_claimed';
		case 'member_joined':
		case 'member_left':
		case 'member_promoted':
			return 'group_members';
		case 'list_shared':
			return 'group_lists';
		case 'secret_santa_drawn':
			return 'secret_santa';
		default:
			return type; // group_updated, profile_updated
	}
}

function feedEntries(ctx: DemoContext): FeedEntry[] {
	const { db, userId: me } = ctx;
	const profile = db.table('profiles').find((p) => p.user_id === me);
	if (profile?.enable_feed === false) return [];

	const hidden: string[] = profile?.feed_hidden ?? [];
	const blocked = new Set(db.table('user_blocks').filter((b) => b.blocker_id === me).map((b) => b.blocked_id));
	const members = db.table('group_members');
	const myGroups = members.filter((m) => m.user_id === me && !m.invite);
	const acceptedIn = (groupId: string, userId: string) => members.some((m) => m.group_id === groupId && m.user_id === userId && !m.invite);
	const sharedTo = (item: Row, groupId: string) =>
		db
			.table('items_lists')
			.filter((il) => il.item_id === item.id)
			.some((il) => db.table('lists_groups').some((lg) => lg.list_id === il.list_id && lg.user_id === il.user_id && lg.group_id === groupId));
	const showsEverything = (userId: string) => db.table('profiles').find((p) => p.user_id === userId)?.enable_lists === false;

	return db.table('activity').flatMap((activity): FeedEntry[] => {
		if (activity.actor_id === me || blocked.has(activity.actor_id)) return [];
		if (activity.audience_user_id && activity.audience_user_id !== me) return [];

		const item = activity.item_id ? db.table('items').find((i) => i.id === activity.item_id) : undefined;
		const claimed = !!activity.item_id && db.table('items_status').some((s) => s.item_id === activity.item_id && s.user_id === me);
		const groupIds = item ? myGroups.filter((m) => acceptedIn(m.group_id, item.user_id) && (showsEverything(item.user_id) || sharedTo(item, m.group_id))).map((m) => m.group_id) : [];

		let visible = false;
		switch (activity.type) {
			case 'item_added':
			case 'item_updated':
				visible = !!item && !item.archived && !item.deleted && !item.shopping_item && groupIds.length > 0;
				break;
			case 'item_removed':
				visible = activity.audience_user_id === me;
				break;
			case 'profile_updated':
				visible = myGroups.some((m) => acceptedIn(m.group_id, activity.actor_id));
				break;
			default:
				visible =
					(activity.type !== 'list_shared' || activity.payload?.child_list === true) &&
					myGroups.some((m) => m.group_id === activity.group_id && activity.created_at >= m.created_at);
		}

		const category = categoryFor(activity.type, claimed);
		return visible && !hidden.includes(category) ? [{ activity, category, groupIds, claimed }] : [];
	});
}

function getFeed(ctx: DemoContext, args: Row) {
	const { db, userId: me } = ctx;
	const limit = Math.min(Math.max(Number(args._limit) || 30, 1), FEED_LIMIT_MAX);
	const before: string | null = args._before ?? null;
	const beforeId: string = args._before_id ?? 'ffffffff-ffff-ffff-ffff-ffffffffffff';

	const profileOf = (userId: string | null) => db.table('profiles').find((p) => p.user_id === userId);
	const myGroups = db.table('group_members').filter((m) => m.user_id === me && !m.invite);

	return feedEntries(ctx)
		.sort((a, b) => (a.activity.created_at === b.activity.created_at ? (a.activity.id < b.activity.id ? 1 : -1) : a.activity.created_at < b.activity.created_at ? 1 : -1))
		.filter(({ activity }) => before === null || activity.created_at < before || (activity.created_at === before && activity.id < beforeId))
		.slice(0, limit)
		.map(({ activity, category, groupIds, claimed }) => {
			const actor = profileOf(activity.actor_id);
			const subject = profileOf(activity.subject_user_id);
			const sharedGroup =
				activity.type === 'profile_updated'
					? myGroups.find((m) => db.table('group_members').some((t) => t.group_id === m.group_id && t.user_id === activity.actor_id && !t.invite))?.group_id
					: undefined;
			const group = db.table('groups').find((g) => g.id === (activity.group_id ?? groupIds[0] ?? sharedGroup));
			const item = activity.item_id ? db.table('items').find((i) => i.id === activity.item_id) : undefined;
			const firstImage = item
				? db
						.table('item_images')
						.filter((img) => img.item_id === item.id)
						.sort((a, b) => a.position - b.position)[0]
				: undefined;
			const childList = item
				? db
						.table('items_lists')
						.filter((il) => il.item_id === item.id)
						.find((il) => db.table('lists').some((l) => l.id === il.list_id && l.user_id === il.user_id && l.child_list))
				: undefined;

			return {
				id: activity.id,
				type: activity.type,
				category,
				created_at: activity.created_at,
				payload: activity.payload ?? {},
				group_ids: groupIds,
				claimed_by_me: claimed,
				actor: actor ? { user_id: actor.user_id, first_name: actor.first_name, last_name: actor.last_name, avatar_token: actor.avatar_token } : null,
				group: group ? { id: group.id, name: group.name, image_token: group.image_token } : null,
				item: item ? { id: item.id, name: item.name, user_id: item.user_id, first_image_id: firstImage?.id ?? null, child_list_id: childList?.list_id ?? null } : null,
				subject: subject ? { user_id: subject.user_id, first_name: subject.first_name, last_name: subject.last_name } : null,
			};
		});
}

function getFeedUnreadCount(ctx: DemoContext) {
	const seenAt = ctx.db.table('profiles').find((p) => p.user_id === ctx.userId)?.feed_seen_at ?? '';
	return Math.min(feedEntries(ctx).filter((e) => e.activity.created_at > seenAt).length, 99);
}

//#endregion

/** save_item_order / save_list_order / save_group_order (0019, 0021): position in the array becomes sort_order. */
function saveOrder(ctx: DemoContext, table: string, ids: string[], idColumn: string, extra?: (row: Row) => Row) {
	(ids ?? []).forEach((id, index) => {
		const row = ctx.db.table(table).find((r) => r[idColumn] === id && r.user_id === ctx.userId);
		if (row) updateRow(ctx, table, row, { sort_order: index + 1, ...extra?.(row) });
	});
	return null;
}

/** search_profiles (0028): full-text prefix match on the name, or an exact email. */
function searchProfiles(ctx: DemoContext, args: Row) {
	const raw = String(args.user_search ?? '');
	const terms = raw
		.replace(/:\*/g, '')
		.toLowerCase()
		.split(/[\s+&|!()']+/)
		.filter(Boolean);
	return ctx.db
		.table('profiles')
		.filter((p) => {
			if (p.email === raw) return true;
			const words = `${p.first_name} ${p.last_name}`.toLowerCase().split(/\s+/);
			return terms.length > 0 && terms.every((term) => words.some((word) => word.startsWith(term)));
		})
		.map((p) => ({ user_id: p.user_id, email: p.email, first_name: p.first_name, last_name: p.last_name }));
}

/** get_groups_without_coowner (0003): groups this owner would leave without any owner. */
function groupsWithoutCoowner(ctx: DemoContext, args: Row) {
	const ownerId = String(args.owner_id);
	const members = ctx.db.table('group_members');
	return members
		.filter((m) => m.user_id === ownerId && m.owner)
		.filter((m) => !members.some((o) => o.group_id === m.group_id && o.owner && o.user_id !== ownerId))
		.map((m) => ({ id: m.group_id, name: ctx.db.table('groups').find((g) => g.id === m.group_id)?.name ?? '', owner_count: 0 }));
}

export function callRpc(ctx: DemoContext, name: string, args: Row): unknown {
	switch (name) {
		case 'get_feed':
			return getFeed(ctx, args);
		case 'get_feed_unread_count':
			return getFeedUnreadCount(ctx);
		case 'save_item_order': {
			const favorites = new Set<string>(args._favorite_ids ?? []);
			return saveOrder(ctx, 'items', args._item_ids, 'id', (row) => ({ favorite: favorites.has(row.id) }));
		}
		case 'save_list_order':
			return saveOrder(ctx, 'lists', args._list_ids, 'id');
		case 'save_group_order':
			return saveOrder(ctx, 'group_members', args._group_ids, 'group_id');
		case 'search_profiles':
			return searchProfiles(ctx, args);
		case 'get_groups_without_coowner':
			return groupsWithoutCoowner(ctx, args);
		case 'report_content':
			insertRow(ctx, 'content_reports', {
				reporter_id: ctx.userId,
				target_type: args._type,
				target_id: args._target_id,
				target_user_id: args._target_user_id,
				reason: args._reason,
				details: args._details,
				group_id: args._group_id,
			});
			return null;
		case 'register_device_token':
			return null;
		case 'accept_link_invite':
			throw new DemoWriteError('Invite links work once you have an account.', 'P0001', 400);
		default:
			warnOnce(`rpc "${name}" is not available in the demo`);
			return null;
	}
}
