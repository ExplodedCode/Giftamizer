// Turns the raw rows read from Supabase into the report model that is embedded
// in the HTML and drawn by template/report.js. Pure functions only (no I/O),
// so the whole thing can be exercised with fixture data.
//
// Definitions follow the schema in Giftamizer-Supabase/volumes/db/giftamizer:
//  * users          = profiles (one per auth user, created by handle_new_user)
//  * items          = wishlist items (items.shopping_item IS NULL); shopping-list
//                     items are someone's private off-list purchases
//  * lists          = custom lists: not the per-user 'default' list, not child lists
//  * separate lists = lists.child_list = true ("Display separately in groups")
//  * memberships    = group_members with invite = false; invite = true is pending

export const DEFAULT_LIST_ID = 'default'; // src/lib/useSupabase/hooks/useLists.tsx
export const ACTIVITY_WEEKS = 26;

const DAY = 86_400_000;
const WEEK = 7 * DAY;
const TOP = 10;
const ROW_CAP = 500; // rows kept per data-health check (the count is always exact)

export const ACTIVITY_TYPES = {
	item_added: 'Items added',
	item_updated: 'Items edited',
	item_removed: 'Claimed items removed',
	member_joined: 'Members joined',
	member_left: 'Members left',
	member_promoted: 'Co-owners added',
	list_shared: 'Separate lists shared',
	secret_santa_drawn: 'Secret Santa drawn',
	group_updated: 'Groups changed',
	profile_updated: 'Profiles updated',
};

const PROVIDER_LABELS = {
	email: 'Email',
	google: 'Google',
	apple: 'Apple',
	facebook: 'Facebook',
	github: 'GitHub',
	azure: 'Microsoft',
	twitter: 'X (Twitter)',
	discord: 'Discord',
	phone: 'Phone',
	anonymous: 'Anonymous',
};

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

function ms(ts) {
	if (!ts) return null;
	const t = Date.parse(ts);
	return Number.isFinite(t) ? t : null;
}

const isoOf = (t) => (t == null ? null : new Date(t).toISOString());
const newestFirst = (a, b) => (ms(b.created_at) ?? 0) - (ms(a.created_at) ?? 0);

function tally(rows, keyOf) {
	const counts = new Map();
	for (const row of rows) {
		const key = keyOf(row);
		if (key != null) counts.set(key, (counts.get(key) ?? 0) + 1);
	}
	return counts;
}

function personName(profile) {
	const name = `${profile?.first_name ?? ''} ${profile?.last_name ?? ''}`.replace(/\s+/g, ' ').trim();
	return name || profile?.email || 'Unknown user';
}

/** First letter of the first and last word ("Ada Lovelace" -> "AL"). */
function initialsOf(name) {
	const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
	if (!words.length) return '?';
	const first = [...words[0]][0] ?? '';
	const last = words.length > 1 ? ([...words[words.length - 1]][0] ?? '') : '';
	return (first + last).toUpperCase() || '?';
}

/** First letter of the first two words ("Smith Family Christmas" -> "SF"). */
function groupInitials(name) {
	const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
	return (words.slice(0, 2).map((w) => [...w][0]).join('') || '?').toUpperCase();
}

function providerLabel(provider) {
	if (!provider) return 'Unknown';
	return PROVIDER_LABELS[provider] ?? provider.charAt(0).toUpperCase() + provider.slice(1);
}

function uniqueDomains(domains) {
	if (!Array.isArray(domains)) return [];
	const clean = domains.filter((d) => typeof d === 'string' && d.trim()).map((d) => d.trim().toLowerCase().replace(/^www\./, ''));
	return [...new Set(clean)];
}

function monthKey(t) {
	const d = new Date(t);
	return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
}

function monthRange(fromT, toT) {
	const from = new Date(fromT);
	const to = new Date(toT);
	const months = [];
	let y = from.getUTCFullYear();
	let m = from.getUTCMonth();
	while (y < to.getUTCFullYear() || (y === to.getUTCFullYear() && m <= to.getUTCMonth())) {
		months.push(`${y}-${String(m + 1).padStart(2, '0')}`);
		if (++m === 12) {
			m = 0;
			y++;
		}
	}
	return months;
}

/** Start (UTC midnight) of the Monday-based week containing `t`. */
export function weekStart(t) {
	const d = new Date(t);
	const sinceMonday = (d.getUTCDay() + 6) % 7;
	return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - sinceMonday);
}

/** Earliest activity row the report needs: the start of the oldest charted week. */
export function activityWindowStart(now) {
	return weekStart(now) - (ACTIVITY_WEEKS - 1) * WEEK;
}

/**
 * For every node of an undirected graph, how many separate parts that still
 * contain people its removal would leave behind (0 or 1 = not a bridge).
 * Iterative Tarjan, so large groups cannot overflow the call stack.
 */
function bridgeParts(adj, isPerson) {
	const n = adj.length;
	const disc = new Int32Array(n).fill(-1);
	const low = new Int32Array(n);
	const parent = new Int32Array(n).fill(-1);
	const next = new Int32Array(n);
	const people = new Int32Array(n); // people in the DFS subtree, including the node itself
	const cut = new Int32Array(n); // separable child subtrees that contain people
	const kept = new Int32Array(n); // people in child subtrees still attached above
	const parts = new Int32Array(n);
	let clock = 0;

	for (let root = 0; root < n; root++) {
		if (disc[root] !== -1) continue;
		const visited = [root];
		const stack = [root];
		disc[root] = low[root] = clock++;
		while (stack.length) {
			const u = stack[stack.length - 1];
			if (next[u] < adj[u].length) {
				const v = adj[u][next[u]++];
				if (disc[v] === -1) {
					parent[v] = u;
					disc[v] = low[v] = clock++;
					visited.push(v);
					stack.push(v);
				} else if (v !== parent[u]) {
					low[u] = Math.min(low[u], disc[v]);
				}
				continue;
			}
			stack.pop();
			if (isPerson(u)) people[u] += 1;
			const p = parent[u];
			if (p === -1) continue;
			low[p] = Math.min(low[p], low[u]);
			people[p] += people[u];
			if (low[u] >= disc[p]) {
				if (people[u] > 0) cut[p]++;
			} else {
				kept[p] += people[u];
			}
		}
		const total = people[root];
		for (const u of visited) {
			const above = parent[u] === -1 ? 0 : total - people[u] + kept[u];
			parts[u] = cut[u] + (above > 0 ? 1 : 0);
		}
	}
	return parts;
}

// ---------------------------------------------------------------------------
// The report model
// ---------------------------------------------------------------------------

/**
 * @param raw  rows keyed by table: profiles, groups, groupMembers, lists, items,
 *             itemsLists, listsGroups, itemsStatus, plus itemImages,
 *             externalInvites, activity and authUsers (each null when unread)
 */
export function buildReport(raw, { now = Date.now(), windowDays = 30, source = '', warnings = [] } = {}) {
	const windowStart = now - windowDays * DAY;
	const isNew = (ts) => {
		const t = ms(ts);
		return t != null && t >= windowStart;
	};

	const profiles = raw.profiles ?? [];
	const groups = raw.groups ?? [];
	const auth = raw.authUsers ? new Map(raw.authUsers.map((u) => [u.id, u])) : null;
	const activity = raw.activity ?? null;

	const profileById = new Map(profiles.map((p) => [p.user_id, p]));
	const groupById = new Map(groups.map((g) => [g.id, g]));
	const nameOf = (id) => (profileById.has(id) ? personName(profileById.get(id)) : 'Deleted user');
	const personRow = (p) => {
		const name = personName(p);
		return { id: p.user_id, name, initials: initialsOf(name), email: p.email ?? '', createdAt: p.created_at ?? null };
	};

	// --- memberships -------------------------------------------------------
	const memberships = (raw.groupMembers ?? []).filter((m) => groupById.has(m.group_id) && profileById.has(m.user_id));
	const accepted = memberships.filter((m) => !m.invite);
	const pendingMembers = memberships.filter((m) => m.invite);
	const membersOfGroup = new Map(groups.map((g) => [g.id, []]));
	const ownersOfGroup = new Map(groups.map((g) => [g.id, []]));
	const groupsOfUser = new Map(profiles.map((p) => [p.user_id, []]));
	for (const m of accepted) {
		membersOfGroup.get(m.group_id).push(m.user_id);
		groupsOfUser.get(m.user_id).push(m.group_id);
		if (m.owner) ownersOfGroup.get(m.group_id).push(m.user_id);
	}
	const pendingByGroup = tally(pendingMembers, (m) => m.group_id);
	const pendingByUser = tally(pendingMembers, (m) => m.user_id);
	const externalInvites = raw.externalInvites ?? null;
	const emailInvitesByGroup = tally(externalInvites ?? [], (r) => r.group_id);

	const connectionsOf = new Map(profiles.map((p) => [p.user_id, new Set()]));
	for (const members of membersOfGroup.values()) {
		for (const a of members) for (const b of members) if (a !== b) connectionsOf.get(a).add(b);
	}

	// --- items ---------------------------------------------------------------
	const items = raw.items ?? [];
	const wishlist = items.filter((i) => !i.shopping_item);
	const stateOf = (i) => (i.deleted ? 'trash' : i.archived ? 'archived' : 'active');
	const activeItems = wishlist.filter((i) => stateOf(i) === 'active');
	const activeItemsByUser = tally(activeItems, (i) => i.user_id);
	const itemImages = raw.itemImages ?? null;
	const photosByItem = tally(itemImages ?? [], (r) => r.item_id);
	const statusByItem = new Map((raw.itemsStatus ?? []).map((s) => [s.item_id, s.status]));

	// --- lists ---------------------------------------------------------------
	const lists = raw.lists ?? [];
	const listKey = (listId, userId) => `${userId}\u0000${listId}`;
	const listByKey = new Map(lists.map((l) => [listKey(l.id, l.user_id), l]));
	const customLists = lists.filter((l) => l.id !== DEFAULT_LIST_ID);
	const regularLists = customLists.filter((l) => !l.child_list);
	const separateLists = customLists.filter((l) => l.child_list);

	const listsOfItem = new Map();
	for (const il of raw.itemsLists ?? []) {
		const list = listByKey.get(listKey(il.list_id, il.user_id));
		if (!list) continue;
		if (!listsOfItem.has(il.item_id)) listsOfItem.set(il.item_id, []);
		listsOfItem.get(il.item_id).push(list);
	}
	const sharedListKeys = new Set();
	const separateListsByGroup = new Map();
	for (const lg of raw.listsGroups ?? []) {
		const key = listKey(lg.list_id, lg.user_id);
		sharedListKeys.add(key);
		const list = listByKey.get(key);
		if (list?.child_list && list.id !== DEFAULT_LIST_ID && groupById.has(lg.group_id)) {
			separateListsByGroup.set(lg.group_id, (separateListsByGroup.get(lg.group_id) ?? 0) + 1);
		}
	}

	// --- last seen: later of Auth's last sign-in and the latest feed event ----
	const lastActivity = new Map();
	for (const a of activity ?? []) {
		const t = ms(a.created_at);
		if (t != null && !(lastActivity.get(a.actor_id) >= t)) lastActivity.set(a.actor_id, t);
	}
	const lastSeenOf = (id) => {
		const signIn = ms(auth?.get(id)?.last_sign_in_at);
		const acted = lastActivity.get(id) ?? null;
		if (signIn == null) return acted;
		return acted == null ? signIn : Math.max(signIn, acted);
	};

	// --- shared row shapes -----------------------------------------------------
	const secretSantaOf = (g) => (g.secret_santa_status === 'on' ? 'on' : g.secret_santa_status === 'off' ? 'off' : 'init');
	const groupRow = (g) => {
		const creatorId = g.created_by ?? ownersOfGroup.get(g.id)[0] ?? null;
		return {
			id: g.id,
			name: g.name || 'Untitled group',
			initials: groupInitials(g.name),
			creator: creatorId ? nameOf(creatorId) : '',
			owners: ownersOfGroup.get(g.id).map(nameOf),
			members: membersOfGroup.get(g.id).length,
			pending: (pendingByGroup.get(g.id) ?? 0) + (emailInvitesByGroup.get(g.id) ?? 0),
			separateLists: separateListsByGroup.get(g.id) ?? 0,
			secretSanta: secretSantaOf(g),
			createdAt: g.created_at ?? null,
		};
	};
	const itemRow = (i) => {
		const owner = nameOf(i.user_id);
		return {
			id: i.id,
			name: i.name || 'Untitled item',
			ownerId: i.user_id,
			owner,
			ownerInitials: initialsOf(owner),
			lists: (listsOfItem.get(i.id) ?? []).filter((l) => l.id !== DEFAULT_LIST_ID).map((l) => ({ name: l.name, separate: Boolean(l.child_list) })),
			domains: uniqueDomains(i.domains),
			photos: photosByItem.get(i.id) ?? 0,
			state: stateOf(i),
			createdAt: i.created_at ?? null,
		};
	};

	// --- growth ------------------------------------------------------------
	const growthSources = { users: profiles, items: wishlist, lists: regularLists, separateLists, groups };
	let first = now;
	for (const rows of Object.values(growthSources)) {
		for (const r of rows) {
			const t = ms(r.created_at);
			if (t != null && t < first) first = t;
		}
	}
	const months = monthRange(first, now);
	const monthIndex = new Map(months.map((m, i) => [m, i]));
	const growth = { months, series: {}, undated: {} };
	for (const [key, rows] of Object.entries(growthSources)) {
		const counts = new Array(months.length).fill(0);
		let undated = 0;
		for (const r of rows) {
			const t = ms(r.created_at);
			const i = t == null ? undefined : monthIndex.get(monthKey(t));
			if (i === undefined) undated++;
			else counts[i]++;
		}
		growth.series[key] = counts;
		growth.undated[key] = undated;
	}

	// --- connections graph & network insights --------------------------------
	const personIndex = new Map(profiles.map((p, i) => [p.user_id, i]));
	const groupIndex = new Map(groups.map((g, i) => [g.id, i]));

	const root = profiles.map((_, i) => i);
	const find = (i) => {
		while (root[i] !== i) {
			root[i] = root[root[i]];
			i = root[i];
		}
		return i;
	};
	for (const members of membersOfGroup.values()) {
		for (let k = 1; k < members.length; k++) {
			const a = find(personIndex.get(members[0]));
			const b = find(personIndex.get(members[k]));
			if (a !== b) root[a] = b;
		}
	}
	const components = new Map();
	profiles.forEach((p, i) => {
		if (!groupsOfUser.get(p.user_id).length) return;
		const r = find(i);
		if (!components.has(r)) components.set(r, []);
		components.get(r).push(i);
	});
	const communities = [...components.values()].filter((c) => c.length >= 2).sort((a, b) => b.length - a.length);
	const communityOf = new Int32Array(profiles.length).fill(-1);
	communities.forEach((members, k) => members.forEach((i) => (communityOf[i] = k)));
	const groupsPerCommunity = new Map();
	for (const g of groups) {
		const members = membersOfGroup.get(g.id);
		if (!members.length) continue;
		const k = communityOf[personIndex.get(members[0])];
		if (k >= 0) groupsPerCommunity.set(k, (groupsPerCommunity.get(k) ?? 0) + 1);
	}

	const P = profiles.length;
	const adjacency = Array.from({ length: P + groups.length }, () => []);
	for (const m of accepted) {
		const a = personIndex.get(m.user_id);
		const b = P + groupIndex.get(m.group_id);
		adjacency[a].push(b);
		adjacency[b].push(a);
	}
	const parts = bridgeParts(adjacency, (node) => node < P);

	const peopleStats = profiles.map((p, i) => ({
		...personRow(p),
		items: activeItemsByUser.get(p.user_id) ?? 0,
		groups: groupsOfUser.get(p.user_id).length,
		connections: connectionsOf.get(p.user_id).size,
		community: communityOf[i],
		parts: parts[i],
	}));
	const topBy = (key) =>
		peopleStats
			.filter((r) => r[key] > 0)
			.sort((a, b) => b[key] - a[key] || a.name.localeCompare(b.name))
			.slice(0, TOP)
			.map((r) => ({ ...r, value: r[key] }));

	const bridges = peopleStats.filter((r) => r.parts >= 2).sort((a, b) => b.parts - a.parts || b.connections - a.connections || a.name.localeCompare(b.name));
	const inCommunities = communities.reduce((sum, c) => sum + c.length, 0);

	const graph = {
		people: profiles.map((p, i) => ({
			id: p.user_id,
			name: peopleStats[i].name,
			initials: peopleStats[i].initials,
			email: p.email ?? '',
			groups: peopleStats[i].groups,
			pending: pendingByUser.get(p.user_id) ?? 0,
			items: peopleStats[i].items,
			connections: peopleStats[i].connections,
			joined: p.created_at ?? null,
			community: communityOf[i],
		})),
		groups: groups.map((g) => {
			const row = groupRow(g);
			return { id: row.id, name: row.name, initials: row.initials, members: row.members, pending: pendingByGroup.get(g.id) ?? 0, owners: row.owners, createdAt: row.createdAt };
		}),
		// [person index, group index, role]: 0 member, 1 owner, 2 pending invite
		links: memberships.map((m) => [personIndex.get(m.user_id), groupIndex.get(m.group_id), m.invite ? 2 : m.owner ? 1 : 0]),
	};

	const insights = {
		communities: communities.length,
		largest: communities[0]?.length ?? 0,
		alone: P - inCommunities,
		bridgeCount: bridges.length,
		list: communities.slice(0, TOP).map((members, k) => ({
			index: k,
			size: members.length,
			groups: groupsPerCommunity.get(k) ?? 0,
			names: members
				.map((i) => peopleStats[i])
				.sort((a, b) => b.connections - a.connections || a.name.localeCompare(b.name))
				.slice(0, 3)
				.map((r) => r.name),
		})),
		mostConnected: topBy('connections'),
		bridges: bridges.slice(0, 15),
	};

	// --- active users ------------------------------------------------------
	let active = { available: false };
	if (auth || activity) {
		const buckets = [
			{ key: 'd7', label: 'In the last 7 days', count: 0 },
			{ key: 'd30', label: '8–30 days ago', count: 0 },
			{ key: 'd90', label: '31–90 days ago', count: 0 },
			{ key: 'older', label: 'More than 90 days ago', count: 0 },
			{ key: 'never', label: auth ? 'Never signed in' : 'No activity in 26 weeks', count: 0 },
		];
		for (const p of profiles) {
			const t = lastSeenOf(p.user_id);
			if (t == null) {
				buckets[4].count++;
				continue;
			}
			const days = (now - t) / DAY;
			buckets[days <= 7 ? 0 : days <= 30 ? 1 : days <= 90 ? 2 : 3].count++;
		}

		const providers = auth
			? [...tally(profiles.filter((p) => auth.has(p.user_id)), (p) => providerLabel(auth.get(p.user_id).provider))]
					.map(([label, count]) => ({ label, count }))
					.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
			: [];

		const firstWeek = activityWindowStart(now);
		const weeks = Array.from({ length: ACTIVITY_WEEKS }, (_, i) => ({ start: isoOf(firstWeek + i * WEEK).slice(0, 10), total: 0, byType: {} }));
		for (const a of activity ?? []) {
			const t = ms(a.created_at);
			if (t == null || t < firstWeek) continue;
			const w = weeks[Math.round((weekStart(t) - firstWeek) / WEEK)];
			if (!w) continue;
			w.total++;
			w.byType[a.type] = (w.byType[a.type] ?? 0) + 1;
		}

		active = {
			available: true,
			authAvailable: Boolean(auth),
			activityAvailable: Boolean(activity),
			buckets,
			active7: buckets[0].count,
			active30: buckets[0].count + buckets[1].count,
			providers,
			weeks: activity ? weeks : [],
			types: ACTIVITY_TYPES,
		};
	}

	// --- gifting -------------------------------------------------------------
	let planned = 0;
	let purchased = 0;
	for (const i of activeItems) {
		const s = statusByItem.get(i.id);
		if (s === 'P') planned++;
		else if (s === 'U') purchased++;
	}
	const domainCounts = new Map();
	let itemsWithDomains = 0;
	for (const i of activeItems) {
		const domains = uniqueDomains(i.domains);
		if (domains.length) itemsWithDomains++;
		for (const d of domains) domainCounts.set(d, (domainCounts.get(d) ?? 0) + 1);
	}
	const gifting = {
		activeItems: activeItems.length,
		available: activeItems.length - planned - purchased,
		planned,
		purchased,
		withPhotos: itemImages ? activeItems.filter((i) => (photosByItem.get(i.id) ?? 0) > 0).length : null,
		withLinks: activeItems.filter((i) => Array.isArray(i.links) && i.links.some((l) => typeof l === 'string' && l.trim())).length,
		itemsWithDomains,
		domains: [...domainCounts]
			.map(([domain, count]) => ({ domain, count }))
			.sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain))
			.slice(0, TOP),
	};

	// --- leaderboards ----------------------------------------------------------
	const leaderboards = {
		byItems: topBy('items'),
		byGroups: topBy('groups'),
		byConnections: topBy('connections'),
		largestGroups: groups
			.map(groupRow)
			.filter((g) => g.members > 0)
			.sort((a, b) => b.members - a.members || a.name.localeCompare(b.name))
			.slice(0, TOP),
	};

	// --- feature adoption --------------------------------------------------
	const countUsers = (test) => profiles.filter(test).length;
	const adoption = {
		users: profiles.length,
		features: [
			{ key: 'lists', label: 'Lists turned on', description: 'Sort items into lists and choose which groups see each one', count: countUsers((p) => p.enable_lists) },
			{ key: 'archive', label: 'Archive turned on', description: 'Keep past items out of sight without deleting them', count: countUsers((p) => p.enable_archive) },
			{ key: 'trash', label: 'Trash turned on', description: 'Deleted items go to a trash they can restore from', count: countUsers((p) => p.enable_trash) },
			{ key: 'snowfall', label: 'Snowfall turned on', description: 'Festive falling snow across the app', count: countUsers((p) => p.enable_snowfall) },
			{ key: 'feed-off', label: 'Feed turned off', description: 'Hid the activity feed (it is on by default)', count: countUsers((p) => p.enable_feed === false) },
			{ key: 'photo', label: 'Uploaded a profile photo', description: 'Has a custom avatar instead of initials', count: countUsers((p) => p.avatar_token != null && Number(p.avatar_token) !== -1) },
			{ key: 'bio', label: 'Wrote a bio', description: 'Filled in the bio shown on their profile', count: countUsers((p) => typeof p.bio === 'string' && p.bio.trim() !== '') },
			{ key: 'promo-off', label: 'Opted out of promotional emails', description: 'Turned off product and promotional email', count: countUsers((p) => p.email_promotional === false) },
			{ key: 'invites-off', label: 'Opted out of invite emails', description: 'Turned off email when invited to a group', count: countUsers((p) => p.email_invites === false) },
		],
	};

	// --- invites & Secret Santa --------------------------------------------
	const secretSanta = { on: 0, init: 0, off: 0 };
	for (const g of groups) secretSanta[secretSantaOf(g)]++;
	const dateOrLast = (d) => ms(d) ?? Number.MAX_SAFE_INTEGER;
	const invites = {
		pendingInApp: pendingMembers.length,
		pendingEmail: externalInvites ? externalInvites.length : null,
		inviteLinkGroups: groups.filter((g) => g.invite_link).length,
		groups: groups.length,
		secretSanta,
		drawn: groups
			.filter((g) => secretSantaOf(g) === 'on')
			.map((g) => ({ ...groupRow(g), exchange: g.secret_santa_name || '', date: g.secret_santa_date || null }))
			.sort((a, b) => dateOrLast(a.date) - dateOrLast(b.date) || a.name.localeCompare(b.name)),
		mostPending: groups
			.map((g) => ({ ...groupRow(g), inApp: pendingByGroup.get(g.id) ?? 0, email: emailInvitesByGroup.get(g.id) ?? 0 }))
			.filter((g) => g.inApp + g.email > 0)
			.sort((a, b) => b.inApp + b.email - (a.inApp + a.email) || a.name.localeCompare(b.name))
			.slice(0, TOP),
	};

	// --- data health -----------------------------------------------------------
	const check = (key, label, description, kind, rows, available = true) => ({ key, label, description, kind, available, count: rows.length, rows: rows.slice(0, ROW_CAP) });
	const listsOn = (userId) => Boolean(profileById.get(userId)?.enable_lists);
	const health = [
		check(
			'no-items',
			'People with no wishlist items',
			"Nothing for anyone to see: no active items (archived and trashed ones don't count).",
			'people',
			[...profiles]
				.filter((p) => !activeItemsByUser.get(p.user_id))
				.sort(newestFirst)
				.map((p) => ({ ...personRow(p), groups: groupsOfUser.get(p.user_id).length })),
		),
		check(
			'no-groups',
			'People in no group',
			'Not an accepted member of any group, so nobody can see their items.',
			'people',
			[...profiles]
				.filter((p) => groupsOfUser.get(p.user_id).length === 0)
				.sort(newestFirst)
				.map((p) => ({ ...personRow(p), items: activeItemsByUser.get(p.user_id) ?? 0, pending: pendingByUser.get(p.user_id) ?? 0 })),
		),
		check(
			'solo-groups',
			'Groups with only one member',
			'Only one accepted member, so nothing is being shared there yet.',
			'groups',
			[...groups]
				.filter((g) => membersOfGroup.get(g.id).length === 1)
				.sort(newestFirst)
				.map((g) => ({ ...groupRow(g), member: nameOf(membersOfGroup.get(g.id)[0]) })),
		),
		check('no-owner', 'Groups with no owner', 'No accepted owner is left to manage members or settings.', 'groups', [...groups].filter((g) => ownersOfGroup.get(g.id).length === 0).sort(newestFirst).map(groupRow)),
		check(
			'unshared-lists',
			'Lists shared with no group',
			"Owner has Lists on, but no group can see this list. The app shows them the same warning.",
			'lists',
			[...lists]
				.filter((l) => listsOn(l.user_id) && !sharedListKeys.has(listKey(l.id, l.user_id)))
				.sort(newestFirst)
				.map((l) => {
					const owner = nameOf(l.user_id);
					return { id: `${l.user_id}/${l.id}`, name: l.name || 'Untitled list', isDefault: l.id === DEFAULT_LIST_ID, separate: Boolean(l.child_list), owner, ownerInitials: initialsOf(owner), createdAt: l.created_at ?? null };
				}),
		),
		check(
			'unlisted-items',
			'Items on no list',
			"Active items of people with Lists on that aren't on any list, so no group sees them.",
			'items',
			[...activeItems]
				.filter((i) => listsOn(i.user_id) && !listsOfItem.get(i.id)?.length)
				.sort(newestFirst)
				.map(itemRow),
		),
		check(
			'unconfirmed',
			'Unconfirmed sign-ups',
			'Signed up but never confirmed their email address.',
			'people',
			auth
				? [...profiles]
						.filter((p) => auth.has(p.user_id) && !auth.get(p.user_id).confirmed)
						.sort(newestFirst)
						.map(personRow)
				: [],
			Boolean(auth),
		),
	];

	// --- assemble ----------------------------------------------------------------
	const authFor = (id) => auth?.get(id) ?? null;
	return {
		meta: {
			generatedAt: isoOf(now),
			source,
			windowDays,
			windowStart: isoOf(windowStart),
			warnings,
			authAvailable: Boolean(auth),
			activityAvailable: Boolean(activity),
			imagesAvailable: Boolean(itemImages),
			emailInvitesAvailable: Boolean(externalInvites),
		},
		totals: {
			users: { total: profiles.length, new: profiles.filter((p) => isNew(p.created_at)).length },
			items: {
				total: wishlist.length,
				new: wishlist.filter((i) => isNew(i.created_at)).length,
				active: activeItems.length,
				archived: wishlist.filter((i) => stateOf(i) === 'archived').length,
				trash: wishlist.filter((i) => stateOf(i) === 'trash').length,
			},
			lists: { total: regularLists.length, new: regularLists.filter((l) => isNew(l.created_at)).length },
			separateLists: { total: separateLists.length, new: separateLists.filter((l) => isNew(l.created_at)).length },
			groups: { total: groups.length, new: groups.filter((g) => isNew(g.created_at)).length },
			memberships: accepted.length,
			pendingInApp: pendingMembers.length,
			pendingEmail: externalInvites ? externalInvites.length : null,
			shoppingItems: items.length - wishlist.length,
		},
		growth,
		newUsers: [...profiles]
			.filter((p) => isNew(p.created_at))
			.sort(newestFirst)
			.map((p) => ({
				...personRow(p),
				lastSeen: isoOf(lastSeenOf(p.user_id)),
				provider: auth ? providerLabel(authFor(p.user_id)?.provider) : null,
				confirmed: auth ? Boolean(authFor(p.user_id)?.confirmed) : null,
				items: activeItemsByUser.get(p.user_id) ?? 0,
				groups: groupsOfUser.get(p.user_id).length,
			})),
		newItems: [...wishlist].filter((i) => isNew(i.created_at)).sort(newestFirst).map(itemRow),
		newGroups: [...groups].filter((g) => isNew(g.created_at)).sort(newestFirst).map(groupRow),
		graph,
		insights,
		active,
		gifting,
		leaderboards,
		adoption,
		invites,
		health,
	};
}
