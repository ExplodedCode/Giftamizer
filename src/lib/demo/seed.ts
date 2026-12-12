// The sample family and friends a demo starts with. Times are relative to when the demo starts,
// so the feed always reads like the last two weeks. People and bios are adapted from
// Giftamizer-Supabase dev/seed-data.js; photos are the free Pexels ones in public/demo.
import { randomId } from '../utils';
import { CURRENT_TERMS_VERSION } from '../terms';
import type { DemoRecord, Row } from './db';
import { PRIMARY_KEYS, rowKey } from './schema';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** An original picture for a sample gift: an emoji on a soft gradient. */
function giftTile(emoji: string, hue: number): string {
	const svg =
		`<svg xmlns="http://www.w3.org/2000/svg" width="600" height="600" viewBox="0 0 600 600">` +
		`<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="hsl(${hue} 85% 93%)"/><stop offset="1" stop-color="hsl(${(hue + 35) % 360} 70% 80%)"/></linearGradient></defs>` +
		`<rect width="600" height="600" fill="url(#g)"/><circle cx="300" cy="300" r="175" fill="#fff" fill-opacity="0.5"/>` +
		`<text x="300" y="312" font-size="200" text-anchor="middle" dominant-baseline="middle" font-family="'Apple Color Emoji','Segoe UI Emoji','Noto Color Emoji',sans-serif">${emoji}</text></svg>`;
	return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

interface GiftSeed {
	key?: string;
	name: string;
	description?: string;
	emoji: string;
	hue: number;
	fields?: Record<string, string>;
	link?: string;
	/** Key of one of the owner's lists; the Default list when left out. */
	list?: string;
	/** Days since it was added. */
	added: number;
}

interface PersonSeed {
	first_name: string;
	last_name: string;
	email: string;
	photo?: string;
	bio: string;
	enable_lists: boolean;
	lists?: { key: string; name: string; child_list: boolean; bio: string; photo?: string }[];
	gifts?: GiftSeed[];
}

const search = (site: 'target' | 'rei' | 'etsy' | 'walmart', query: string) => {
	const q = encodeURIComponent(query).replace(/%20/g, '+');
	switch (site) {
		case 'target':
			return `https://www.target.com/s?searchTerm=${q}`;
		case 'rei':
			return `https://www.rei.com/search?q=${q}`;
		case 'etsy':
			return `https://www.etsy.com/search?q=${q}`;
		case 'walmart':
			return `https://www.walmart.com/search?q=${q}`;
	}
};

const ME: PersonSeed = {
	first_name: 'Jordan',
	last_name: 'Rivera',
	email: 'jordan@example.com',
	bio: '',
	enable_lists: false,
	gifts: [
		{ name: 'Wool hiking socks', description: 'The thick, cushioned kind. My current pair has seen too many trails.', emoji: '🧦', hue: 200, fields: { Size: 'M', Color: 'Charcoal' }, link: search('rei', 'wool hiking socks'), added: 6 },
		{ name: 'Gooseneck pour-over kettle', description: 'Temperature control would make weekend coffee a little fancier.', emoji: '☕', hue: 25, link: search('target', 'gooseneck kettle'), added: 5 },
		{ name: 'Pottery class for two', description: 'The studio downtown runs beginner nights on Fridays. Bonus points if you come with me!', emoji: '🏺', hue: 15, added: 3 },
	],
};

type PersonKey = 'alice' | 'ben' | 'carla' | 'diego' | 'erin' | 'rose' | 'theo';

const PEOPLE: Record<PersonKey, PersonSeed> = {
	alice: {
		first_name: 'Alice',
		last_name: 'Whitaker',
		email: 'alice@example.com',
		photo: 'people/alice.jpg',
		bio: 'Coffee snob, always cold, happiest with a good book. Women’s M in tops and robes, shoe size 8. Anything cozy is a safe bet!',
		enable_lists: false,
		gifts: [
			{ key: 'robe', name: 'Plush hooded bathrobe', description: 'Basically a hotel robe I’m allowed to keep.', emoji: '🛁', hue: 280, fields: { Size: 'M', Color: 'White' }, link: search('target', 'plush hooded robe'), added: 13 },
			{ key: 'throw', name: 'Chunky knit throw blanket', description: 'For reading on the couch all winter.', emoji: '🧶', hue: 330, fields: { Color: 'Grey' }, link: search('etsy', 'chunky knit throw'), added: 12 },
			{ key: 'candles', name: 'Holiday candle trio', description: 'Anything that smells like pine and cinnamon.', emoji: '🕯️', hue: 40, added: 11 },
			{ key: 'novel', name: 'A new mystery novel', description: 'Something twisty for book club. Surprise me!', emoji: '📚', hue: 210, added: 9 },
			{ key: 'mug', name: 'Insulated travel mug', description: 'Leakproof, so it can ride in my bag.', emoji: '🥤', hue: 170, fields: { Size: '16 oz' }, added: 1 },
		],
	},
	ben: {
		first_name: 'Ben',
		last_name: 'Novak',
		email: 'ben@example.com',
		photo: 'people/ben.jpg',
		bio: 'Board game collector, weekend pizza guy, so-so chef with excellent equipment. Please no more aprons.',
		enable_lists: true,
		lists: [{ key: 'holiday', name: 'Holiday Wishlist', child_list: false, bio: 'The big stuff. Totally fine to go in on these together.', photo: 'lists/holiday.jpg' }],
		gifts: [
			{ key: 'pizza', name: 'Outdoor pizza oven', description: 'The dream. Happy for people to go in on this one together.', emoji: '🍕', hue: 10, link: search('target', 'outdoor pizza oven'), list: 'holiday', added: 12 },
			{ key: 'dutch', name: 'Enameled cast iron Dutch oven', description: 'For soups and bread all winter.', emoji: '🍲', hue: 0, fields: { Color: 'Cherry red', Size: '6 qt' }, list: 'holiday', added: 10 },
			{ key: 'knife', name: '8-inch chef’s knife', description: 'Mine is older than I am.', emoji: '🔪', hue: 220, link: search('walmart', 'chef knife 8 inch'), list: 'holiday', added: 9 },
			{ key: 'game', name: 'Classic strategy board game', description: 'Trading, building and arguing about sheep.', emoji: '🎲', hue: 120, list: 'holiday', added: 0.125 },
			{ key: 'tool', name: 'Pocket multi-tool', description: 'Pliers, screwdrivers, the works.', emoji: '🛠️', hue: 45, list: 'holiday', added: 2 },
		],
	},
	carla: {
		first_name: 'Carla',
		last_name: 'Chen',
		email: 'carla@example.com',
		photo: 'people/carla.jpg',
		bio: 'Plant parent and mom to Jack (7) and Lily (5). The kids each have their own list, so please check there first!',
		enable_lists: true,
		lists: [
			{ key: 'mom', name: 'Mom’s Wishlist', child_list: false, bio: 'Plants, quiet and pans that don’t stick.' },
			{ key: 'jack', name: 'Jack', child_list: true, bio: 'Age 7. Loves dinosaurs, outer space and building things. Size 8 shirts, size 1 shoes.', photo: 'people/jack.jpg' },
			{ key: 'lily', name: 'Lily', child_list: true, bio: 'Age 5. Cartoon superfan, ice cream shop owner, very fast. Size 5T, size 11 shoes. Favorite color is green this week.', photo: 'people/lily.jpg' },
		],
		gifts: [
			{ key: 'plant', name: 'Large potted houseplant', description: 'Something leafy and hard to kill.', emoji: '🪴', hue: 130, list: 'mom', added: 10 },
			{ key: 'pans', name: 'Nonstick frying pan set', emoji: '🍳', hue: 35, link: search('target', 'nonstick frying pan set'), list: 'mom', added: 10 },
			{ key: 'headphones', name: 'Noise-cancelling headphones', description: 'For five minutes of quiet. Please.', emoji: '🎧', hue: 260, list: 'mom', added: 8 },
			{ key: 'dig', name: 'Dinosaur fossil dig kit', description: 'He wants to be a paleontologist this month.', emoji: '🦕', hue: 95, list: 'jack', added: 7 },
			{ key: 'stars', name: 'Galaxy star projector', description: 'For his ceiling. He really wants to see Saturn.', emoji: '🌌', hue: 245, list: 'jack', added: 7 },
			{ key: 'shuttle', name: 'Space shuttle building set', emoji: '🚀', hue: 205, fields: { Ages: '6+' }, list: 'jack', added: 6 },
			{ key: 'icecream', name: 'Pretend ice cream shop', description: 'Lily is open for business.', emoji: '🍦', hue: 320, list: 'lily', added: 4 },
			{ key: 'bike', name: 'Balance bike', emoji: '🚲', hue: 140, fields: { Color: 'Green' }, link: search('walmart', 'balance bike'), list: 'lily', added: 4 },
			{ key: 'books', name: 'Picture book bundle', description: 'Bedtime stories, the sillier the better.', emoji: '📖', hue: 50, list: 'lily', added: 3 },
		],
	},
	diego: {
		first_name: 'Diego',
		last_name: 'Ramirez',
		email: 'diego@example.com',
		photo: 'people/diego.jpg',
		bio: 'Trail runner, weekend camper and cold brew enthusiast. Shoe size 10.5.',
		enable_lists: false,
		gifts: [
			{ key: 'shoes', name: 'Trail running shoes', emoji: '👟', hue: 190, fields: { Size: '10.5' }, link: search('rei', 'trail running shoes'), added: 6 },
			{ key: 'hammock', name: 'Camping hammock', description: 'Lightweight, with straps that won’t hurt the trees.', emoji: '🏕️', hue: 110, link: search('rei', 'camping hammock'), added: 0.25 },
			{ key: 'turntable', name: 'Turntable for my records', emoji: '🎶', hue: 300, added: 5 },
			{ key: 'coldbrew', name: 'Cold brew coffee maker', emoji: '🧊', hue: 180, added: 5 },
		],
	},
	erin: {
		first_name: 'Erin',
		last_name: 'Gallagher',
		email: 'erin@example.com',
		photo: 'people/erin.jpg',
		bio: 'Books, hikes and too many houseplants. Training for my first trail half marathon in the spring!',
		enable_lists: false,
		gifts: [
			{ name: 'Hydration running vest', emoji: '🎽', hue: 160, fields: { Size: 'S' }, added: 8 },
			{ name: 'Hiking guidebook for the state parks', emoji: '🗺️', hue: 75, added: 6 },
		],
	},
	// Only so that inviting someone by name finds a person
	rose: { first_name: 'Rose', last_name: 'Bennett', email: 'grandma.rose@example.com', bio: 'Grandma to everyone. Bakes for every occasion.', enable_lists: false },
	theo: { first_name: 'Theo', last_name: 'Rivera', email: 'uncle.theo@example.com', bio: '', enable_lists: false },
};


export function createSeed(sessionId: string): DemoRecord {
	const now = Date.now();
	const at = (msAgo: number) => new Date(now - msAgo).toISOString();
	const uuid = () => randomId();

	const tables: Record<string, Row[]> = Object.fromEntries(Object.keys(PRIMARY_KEYS).map((table) => [table, []]));
	const images: Record<string, string> = {};
	const add = (table: string, row: Row) => {
		tables[table].push(row);
		return row;
	};

	const me = uuid();
	const ids = Object.fromEntries(Object.keys(PEOPLE).map((key) => [key, uuid()])) as Record<PersonKey, string>;
	const listIds: Record<string, string> = {};
	const itemIds: Record<string, string> = {};

	const addPerson = (userId: string, person: PersonSeed, isMe: boolean) => {
		const avatarToken = person.photo ? now - 30 * DAY : null;
		add('profiles', {
			user_id: userId,
			email: person.email,
			first_name: person.first_name,
			last_name: person.last_name,
			bio: person.bio,
			enable_lists: person.enable_lists,
			enable_archive: false,
			enable_trash: false,
			enable_snowfall: false,
			enable_feed: true,
			email_promotional: true,
			email_invites: true,
			avatar_token: avatarToken,
			home: '/',
			// the demo account gets the welcome dialog; the sample people are long past it
			tour: isMe ? {} : { welcome: true, checklist_hidden: true },
			feed_hidden: [],
			feed_seen_at: isMe ? at(2 * DAY) : at(0),
			feed_notify: false,
			terms_version: CURRENT_TERMS_VERSION,
			terms_accepted_at: at(isMe ? 0 : 60 * DAY),
			created_at: at(isMe ? 0 : 60 * DAY),
			updated_at: at(isMe ? 0 : 30 * DAY),
		});
		if (person.photo) images[`avatars/${userId}`] = `/demo/${person.photo}`;

		// handle_new_user: everyone has a Default list
		add('lists', { id: 'default', user_id: userId, name: 'Default', child_list: false, bio: null, avatar_token: null, pinned: true, sort_order: 1, created_at: at(60 * DAY), updated_at: at(60 * DAY) });
		person.lists?.forEach((list, index) => {
			const id = uuid();
			listIds[`${userId}:${list.key}`] = id;
			add('lists', {
				id,
				user_id: userId,
				name: list.name,
				child_list: list.child_list,
				bio: list.bio,
				avatar_token: list.photo ? now - 20 * DAY : null,
				pinned: true,
				sort_order: index + 2,
				created_at: at(20 * DAY),
				updated_at: at(20 * DAY),
			});
			if (list.photo) images[`lists/${id}`] = `/demo/${list.photo}`;
		});

		person.gifts?.forEach((gift, index) => {
			const id = uuid();
			if (gift.key) itemIds[`${userId}:${gift.key}`] = id;
			const links = gift.link ? [gift.link] : null;
			add('items', {
				id,
				user_id: userId,
				name: gift.name,
				description: gift.description ?? '',
				links,
				domains: links ? [new URL(links[0]).hostname.replace('www.', '')] : null,
				custom_fields: gift.fields ? Object.entries(gift.fields).map(([name, value], i) => ({ id: i + 1, name, value })) : null,
				archived: false,
				deleted: false,
				image_token: null,
				shopping_item: null,
				favorite: false,
				sort_order: index + 1,
				created_at: at(gift.added * DAY),
				updated_at: at(gift.added * DAY),
			});
			const imageId = uuid();
			add('item_images', { id: imageId, item_id: id, user_id: userId, position: 0, created_at: at(gift.added * DAY) });
			images[`items/${id}/${imageId}`] = giftTile(gift.emoji, gift.hue);
			add('items_lists', { item_id: id, list_id: gift.list ? listIds[`${userId}:${gift.list}`] : 'default', user_id: userId });
		});
	};

	addPerson(me, ME, true);
	(Object.keys(PEOPLE) as PersonKey[]).forEach((key) => addPerson(ids[key], PEOPLE[key], false));
	add('user_roles', { user_id: me, roles: ['user'] });
	add('system', { id: uuid(), maintenance: false, updated_at: at(90 * DAY), updated_by: null });

	//#region Groups

	const holiday = uuid();
	const gameNight = uuid();
	add('groups', { id: holiday, name: 'Holiday Gift Exchange', image_token: now - 13 * DAY, secret_santa: { status: 'init' }, invite_link: true, created_at: at(20 * DAY), updated_at: at(13 * DAY) });
	add('groups', { id: gameNight, name: 'Game Night Crew', image_token: now - 30 * DAY, secret_santa: { status: 'init' }, invite_link: true, created_at: at(40 * DAY), updated_at: at(30 * DAY) });
	images[`groups/${holiday}`] = '/demo/groups/holiday-gift-exchange.jpg';
	images[`groups/${gameNight}`] = '/demo/groups/game-night.jpg';

	const member = (group_id: string, user_id: string, joinedDaysAgo: number, extra: Row = {}) =>
		add('group_members', { group_id, user_id, owner: false, invite: false, pinned: true, sort_order: 1, created_at: at(joinedDaysAgo * DAY), updated_at: at(joinedDaysAgo * DAY), ...extra });
	member(holiday, me, 20, { owner: true });
	member(holiday, ids.carla, 19, { owner: true });
	member(holiday, ids.alice, 18);
	member(holiday, ids.ben, 18);
	member(holiday, ids.diego, 11);
	member(gameNight, ids.erin, 40, { owner: true });
	member(gameNight, ids.ben, 39, { sort_order: 2 });
	member(gameNight, ids.diego, 38, { sort_order: 2 });
	// an invitation waiting for the demo account
	member(gameNight, me, 1, { invite: true, sort_order: 2 });

	const share = (userId: string, listKey: string, groupId: string) => add('lists_groups', { list_id: listIds[`${userId}:${listKey}`], group_id: groupId, user_id: userId });
	share(ids.ben, 'holiday', holiday);
	share(ids.ben, 'holiday', gameNight);
	share(ids.carla, 'mom', holiday);
	share(ids.carla, 'jack', holiday);
	share(ids.carla, 'lily', holiday);

	add('notifications', {
		id: uuid(),
		user_id: me,
		title: 'New Group Invite!',
		body: 'You’ve been invited to join Game Night Crew!',
		action: 'openInvite',
		icon: 'GroupAdd',
		seen: false,
		created_at: at(1 * DAY),
	});

	//#endregion

	//#region Claims (P = planned, U = purchased)

	const item = (person: PersonKey, key: string) => itemIds[`${ids[person]}:${key}`];
	add('items_status', { item_id: item('alice', 'throw'), user_id: ids.ben, status: 'P' });
	add('items_status', { item_id: item('ben', 'dutch'), user_id: ids.carla, status: 'U' });
	add('items_status', { item_id: item('carla', 'dig'), user_id: ids.diego, status: 'P' });
	add('items_status', { item_id: item('alice', 'candles'), user_id: me, status: 'P' });
	add('items_status', { item_id: item('carla', 'bike'), user_id: me, status: 'U' });

	// something the demo account is buying that isn't on anyone's list
	const tickets = uuid();
	const ticketsImage = uuid();
	add('items', {
		id: tickets,
		user_id: me,
		name: 'Concert tickets',
		description: 'Two seats for the show Diego keeps talking about.',
		links: null,
		domains: null,
		custom_fields: null,
		archived: false,
		deleted: false,
		image_token: null,
		shopping_item: ids.diego,
		favorite: false,
		sort_order: 0,
		created_at: at(2 * DAY),
		updated_at: at(2 * DAY),
	});
	add('item_images', { id: ticketsImage, item_id: tickets, user_id: me, position: 0, created_at: at(2 * DAY) });
	images[`items/${tickets}/${ticketsImage}`] = giftTile('🎟️', 350);
	add('items_status', { item_id: tickets, user_id: me, status: 'P' });

	//#endregion

	//#region Feed (activity, as the 0016 triggers would have logged it)

	const event = (type: string, actor: PersonKey, hoursAgo: number, fields: Row = {}) =>
		add('activity', { id: uuid(), type, actor_id: ids[actor], group_id: null, item_id: null, subject_user_id: null, audience_user_id: null, payload: {}, created_at: at(hoursAgo * HOUR), ...fields });
	event('group_updated', 'carla', 13 * 24, { group_id: holiday, payload: { fields: ['image'] } });
	event('item_added', 'alice', 13 * 24, { item_id: item('alice', 'robe'), payload: { name: 'Plush hooded bathrobe' } });
	event('item_added', 'ben', 12 * 24, { item_id: item('ben', 'pizza'), payload: { name: 'Outdoor pizza oven' } });
	event('list_shared', 'carla', 12 * 24 - 1, { group_id: holiday, payload: { list_id: listIds[`${ids.carla}:lily`], list_name: 'Lily', child_list: true } });
	event('list_shared', 'carla', 12 * 24 - 2, { group_id: holiday, payload: { list_id: listIds[`${ids.carla}:jack`], list_name: 'Jack', child_list: true } });
	event('member_joined', 'diego', 11 * 24, { group_id: holiday, subject_user_id: ids.diego });
	event('item_added', 'carla', 10 * 24, { item_id: item('carla', 'plant'), payload: { name: 'Large potted houseplant' } });
	event('profile_updated', 'alice', 9 * 24, { payload: { fields: ['avatar'] } });
	event('item_updated', 'ben', 8 * 24, { item_id: item('ben', 'knife'), payload: { name: '8-inch chef’s knife', fields: ['description', 'links'] } });
	event('item_added', 'carla', 7 * 24, { item_id: item('carla', 'dig'), payload: { name: 'Dinosaur fossil dig kit' } });
	event('item_added', 'diego', 6 * 24, { item_id: item('diego', 'shoes'), payload: { name: 'Trail running shoes' } });
	event('item_updated', 'alice', 5 * 24, { item_id: item('alice', 'candles'), payload: { name: 'Holiday candle trio', fields: ['description'] } });
	event('item_added', 'carla', 4 * 24, { item_id: item('carla', 'icecream'), payload: { name: 'Pretend ice cream shop' } });
	event('profile_updated', 'diego', 3 * 24, { payload: { fields: ['bio'] } });
	event('item_added', 'ben', 2 * 24 - 3, { item_id: item('ben', 'tool'), payload: { name: 'Pocket multi-tool' } });
	event('item_added', 'alice', 24, { item_id: item('alice', 'mug'), payload: { name: 'Insulated travel mug' } });
	event('item_updated', 'carla', 20, { item_id: item('carla', 'bike'), payload: { name: 'Balance bike', fields: ['details'] } });
	event('item_added', 'diego', 6, { item_id: item('diego', 'hammock'), payload: { name: 'Camping hammock' } });
	event('item_added', 'ben', 3, { item_id: item('ben', 'game'), payload: { name: 'Classic strategy board game' } });

	//#endregion

	const seeded = Object.fromEntries(Object.entries(tables).map(([table, rows]) => [table, rows.map((row) => rowKey(table, row))]));
	const seedProfile = { ...tables.profiles.find((p) => p.user_id === me)! };

	return { id: sessionId, userId: me, createdAt: now, updatedAt: now, tables, images, seeded, seedProfile };
}
