/* Giftamizer database report: browser side.
 *
 * Draws the whole page from the JSON in #report-data (built by
 * reporting/lib/analytics.mjs). Data only ever reaches the page through
 * textContent / text nodes, never innerHTML, so a name cannot inject markup;
 * the one innerHTML is the constant icon markup below.
 *
 * Icons: Lucide (https://lucide.dev), ISC licence.
 */
(() => {
	'use strict';

	const data = JSON.parse(document.getElementById('report-data').textContent);
	const meta = data.meta;
	const W = meta.windowDays;
	const REF = Date.parse(meta.generatedAt);
	const THEME_KEY = 'giftamizer-report-theme';

	// --- icons ----------------------------------------------------------------
	const ICONS = {
		activity: '<path d="M22 12h-2.48a2 2 0 0 0-1.93 1.46l-2.35 8.36a.25.25 0 0 1-.48 0L9.24 2.18a.25.25 0 0 0-.48 0l-2.35 8.36A2 2 0 0 1 4.49 12H2"/>',
		archive: '<rect width="20" height="5" x="2" y="3" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
		baby: '<path d="M10 16c.5.3 1.2.5 2 .5s1.5-.2 2-.5"/><path d="M15 12h.01"/><path d="M19.38 6.813A9 9 0 0 1 20.8 10.2a2 2 0 0 1 0 3.6 9 9 0 0 1-17.6 0 2 2 0 0 1 0-3.6A9 9 0 0 1 12 3c2 0 3.5 1.1 3.5 2.5s-.9 2.5-2 2.5c-.8 0-1.5-.4-1.5-1"/><path d="M9 12h.01"/>',
		check: '<path d="M20 6 9 17l-5-5"/>',
		'chevron-down': '<path d="m6 9 6 6 6-6"/>',
		'chevron-right': '<path d="m9 18 6-6-6-6"/>',
		'clipboard-list': '<rect width="8" height="4" x="8" y="2" rx="1" ry="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/><path d="M12 11h4"/><path d="M12 16h4"/><path d="M8 11h.01"/><path d="M8 16h.01"/>',
		clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
		crown: '<path d="M11.562 3.266a.5.5 0 0 1 .876 0L15.39 8.87a1 1 0 0 0 1.516.294L21.183 5.5a.5.5 0 0 1 .798.519l-2.834 10.246a1 1 0 0 1-.956.734H5.81a1 1 0 0 1-.957-.734L2.02 6.02a.5.5 0 0 1 .798-.519l4.276 3.664a1 1 0 0 0 1.516-.294z"/><path d="M5 21h14"/>',
		database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>',
		gift: '<path d="M12 7v14"/><path d="M20 11v8a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-8"/><path d="M7.5 7a1 1 0 0 1 0-5A4.8 8 0 0 1 12 7a4.8 8 0 0 1 4.5-5 1 1 0 0 1 0 5"/><rect x="3" y="7" width="18" height="4" rx="1"/>',
		'heart-pulse': '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/><path d="M3.22 13H9.5l.5-1 2 4.5 2-7 1.5 3.5h5.27"/>',
		'layout-dashboard': '<rect width="7" height="9" x="3" y="3" rx="1"/><rect width="7" height="5" x="14" y="3" rx="1"/><rect width="7" height="9" x="14" y="12" rx="1"/><rect width="7" height="5" x="3" y="16" rx="1"/>',
		link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
		mail: '<path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"/><rect x="2" y="4" width="20" height="16" rx="2"/>',
		maximize: '<path d="M8 3H5a2 2 0 0 0-2 2v3"/><path d="M21 8V5a2 2 0 0 0-2-2h-3"/><path d="M3 16v3a2 2 0 0 0 2 2h3"/><path d="M16 21h3a2 2 0 0 0 2-2v-3"/>',
		minus: '<path d="M5 12h14"/>',
		monitor: '<rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/>',
		moon: '<path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401"/>',
		plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
		printer: '<path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><path d="M6 9V3a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v6"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
		search: '<path d="m21 21-4.34-4.34"/><circle cx="11" cy="11" r="8"/>',
		'share-2': '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><line x1="8.59" x2="15.42" y1="13.51" y2="17.49"/><line x1="15.41" x2="8.59" y1="6.51" y2="10.49"/>',
		'shopping-bag': '<path d="M16 10a4 4 0 0 1-8 0"/><path d="M3.103 6.034h17.794"/><path d="M3.4 5.467a2 2 0 0 0-.4 1.2V20a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6.667a2 2 0 0 0-.4-1.2l-2-2.667A2 2 0 0 0 17 2H7a2 2 0 0 0-1.6.8z"/>',
		sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
		'toggle-right': '<circle cx="15" cy="12" r="3"/><rect width="20" height="14" x="2" y="5" rx="7"/>',
		'trash-2': '<path d="M10 11v6"/><path d="M14 11v6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
		'trending-up': '<path d="M16 7h6v6"/><path d="m22 7-8.5 8.5-5-5L2 17"/>',
		'triangle-alert': '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
		trophy: '<path d="M10 14.66V17a1 1 0 0 1-1 1 2 2 0 0 0-2 2v2"/><path d="M14 14.66V17a1 1 0 0 0 1 1 2 2 0 0 1 2 2v2"/><path d="M17.916 10H19.5A2.5 2.5 0 0 0 22 7.5V5a1 1 0 0 0-1-1h-3"/><path d="M4 22h16"/><path d="M6 9a6 6 0 0 0 12 0V3a1 1 0 0 0-1-1H7a1 1 0 0 0-1 1z"/><path d="M6.084 10H4.5A2.5 2.5 0 0 1 2 7.5V5a1 1 0 0 1 1-1h3"/>',
		'user-plus': '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" x2="19" y1="8" y2="14"/><line x1="22" x2="16" y1="11" y2="11"/>',
		'user-round': '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
		users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><path d="M16 3.128a4 4 0 0 1 0 7.744"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><circle cx="9" cy="7" r="4"/>',
		waypoints: '<path d="m10.586 5.414-5.172 5.172"/><path d="m18.586 13.414-5.172 5.172"/><path d="M6 12h12"/><circle cx="12" cy="20" r="2"/><circle cx="12" cy="4" r="2"/><circle cx="20" cy="12" r="2"/><circle cx="4" cy="12" r="2"/>',
	};
	// The site's gift mark (src/components/SvgIcons.tsx GiftIcon).
	const GIFT_PATH =
		'M314.6,155.9l45.4,77.2h-1.7h-93.9c-28.8,0-52.2-23.3-52.2-52.2s23.3-52.2,52.2-52.2h2.9 C286.7,128.8,304.8,139.1,314.6,155.9z M149.6,180.9c0,18.8,4.6,36.5,12.5,52.2h-54.2c-23.1,0-41.7,18.6-41.7,41.7v83.5 c0,23.1,18.6,41.7,41.7,41.7h584.2c23.1,0,41.7-18.6,41.7-41.7v-83.5c0-23.1-18.6-41.7-41.7-41.7h-54.2c8-15.6,12.5-33.4,12.5-52.2 c0-63.4-51.4-114.7-114.7-114.7h-2.9c-41.6,0-80.2,22-101.3,57.9L400,177.7l-31.4-53.5c-21.1-36-59.7-58-101.3-58h-2.9 C201,66.2,149.6,117.6,149.6,180.9z M587.8,180.9c0,28.8-23.3,52.2-52.2,52.2h-93.9H440l45.4-77.2c9.9-16.8,27.9-27.1,47.3-27.1h2.9 C564.4,128.8,587.8,152.1,587.8,180.9z M107.9,441.7v229.5c0,34.6,28,62.6,62.6,62.6h187.8V441.7H107.9z M441.7,733.8h187.8 c34.6,0,62.6-28,62.6-62.6V441.7H441.7V733.8z';

	// --- DOM helpers ------------------------------------------------------------
	const SVG_NS = 'http://www.w3.org/2000/svg';

	function setProps(node, props) {
		if (!props) return;
		for (const [key, value] of Object.entries(props)) {
			if (value == null || value === false) continue;
			if (key === 'text') node.textContent = String(value);
			else if (key === 'style') Object.assign(node.style, value);
			else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2), value);
			else node.setAttribute(key, value === true ? '' : String(value));
		}
	}

	function append(node, children) {
		for (const child of children.flat(Infinity)) {
			if (child == null || child === false || child === '') continue;
			node.append(child instanceof Node ? child : document.createTextNode(String(child)));
		}
		return node;
	}

	function h(tag, props, ...children) {
		const node = document.createElement(tag);
		setProps(node, props);
		return append(node, children);
	}

	function s(tag, props, ...children) {
		const node = document.createElementNS(SVG_NS, tag);
		setProps(node, props);
		return append(node, children);
	}

	function icon(name, extraClass) {
		const el = document.createElementNS(SVG_NS, 'svg');
		el.setAttribute('viewBox', '0 0 24 24');
		el.setAttribute('class', extraClass ? `icon ${extraClass}` : 'icon');
		el.setAttribute('aria-hidden', 'true');
		el.innerHTML = ICONS[name] ?? '';
		return el;
	}

	const giftLogo = () => s('svg', { viewBox: '0 0 800 800', 'aria-hidden': 'true' }, s('path', { d: GIFT_PATH }));

	// --- formatting ----------------------------------------------------------------
	const nf = new Intl.NumberFormat();
	const pf = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 0 });
	const pf1 = new Intl.NumberFormat(undefined, { style: 'percent', maximumFractionDigits: 1 });
	const df = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
	const dtf = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
	const dayUTC = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' });
	const monthLongF = new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
	const monthShortF = new Intl.DateTimeFormat(undefined, { month: 'short', timeZone: 'UTC' });
	const weekF = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' });
	const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

	const num = (n) => nf.format(n ?? 0);
	const pct = (part, whole) => (whole ? pf.format(part / whole) : '–');
	const pctFine = (part, whole) => (whole ? pf1.format(part / whole) : '–');
	const plural = (n, one, many) => (n === 1 ? one : many);
	const monthDate = (key) => {
		const [y, m] = key.split('-').map(Number);
		return new Date(Date.UTC(y, m - 1, 1));
	};
	const monthLong = (key) => monthLongF.format(monthDate(key));

	function relative(iso) {
		const t = Date.parse(iso);
		if (!Number.isFinite(t)) return '—';
		const diff = (t - REF) / 1000;
		const abs = Math.abs(diff);
		const units = [
			['year', 31536000],
			['month', 2592000],
			['week', 604800],
			['day', 86400],
			['hour', 3600],
			['minute', 60],
		];
		for (const [unit, seconds] of units) if (abs >= seconds) return rtf.format(Math.round(diff / seconds), unit);
		return 'just now';
	}

	// Secret Santa dates are stored as plain text by the app.
	function exchangeDate(value) {
		if (!value) return null;
		if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return dayUTC.format(new Date(`${value}T00:00:00Z`));
		const t = Date.parse(value);
		return Number.isFinite(t) ? df.format(new Date(t)) : value;
	}

	// --- tooltip ---------------------------------------------------------------------
	let tipEl = null;

	function tipNodes({ title, sub, rows = [], note }) {
		const out = [];
		if (title) out.push(h('div', { class: 'tt-title', text: title }));
		if (sub) out.push(h('div', { class: 'tt-sub', text: sub }));
		if (rows.length && out.length) out.push(h('div', { class: 'tt-sep' }));
		for (const [label, value] of rows) out.push(h('div', { class: 'tt-row' }, h('span', { text: label }), h('span', { text: value })));
		if (note) out.push(h('div', { class: 'tt-sub', style: { marginTop: '0.25rem' }, text: note }));
		return out;
	}

	function showTip(spec, x, y) {
		if (!tipEl) {
			tipEl = h('div', { class: 'tooltip', role: 'tooltip' });
			document.body.append(tipEl);
		}
		tipEl.replaceChildren(...tipNodes(spec));
		tipEl.classList.add('show');
		moveTip(x, y);
	}

	function moveTip(x, y) {
		if (!tipEl) return;
		const pad = 14;
		const { width, height } = tipEl.getBoundingClientRect();
		let left = x + pad;
		let top = y + pad;
		if (left + width > window.innerWidth - 8) left = x - width - pad;
		if (top + height > window.innerHeight - 8) top = y - height - pad;
		tipEl.style.transform = `translate(${Math.round(Math.max(8, left))}px, ${Math.round(Math.max(8, top))}px)`;
	}

	function hideTip() {
		tipEl?.classList.remove('show');
	}

	function hoverTip(el, spec) {
		el.addEventListener('pointerenter', (e) => showTip(spec(), e.clientX, e.clientY));
		el.addEventListener('pointermove', (e) => moveTip(e.clientX, e.clientY));
		el.addEventListener('pointerleave', hideTip);
	}

	// Redraws `draw(width)` whenever the container's width changes.
	function responsive(container, draw) {
		let last = -1;
		let frame = 0;
		const run = () => {
			frame = 0;
			const width = Math.floor(container.clientWidth);
			if (width > 0 && width !== last) {
				last = width;
				draw(width);
			}
		};
		new ResizeObserver(() => {
			if (!frame) frame = requestAnimationFrame(run);
		}).observe(container);
	}

	// --- building blocks ------------------------------------------------------------
	function card({ title, description, actions, flush } = {}, ...body) {
		return h(
			'div',
			{ class: flush ? 'card card-flush' : 'card' },
			(title || description || actions) &&
				h(
					'div',
					{ class: actions ? 'card-header row' : 'card-header' },
					h('div', { style: { minWidth: 0 } }, title && h('div', { class: 'card-title', text: title }), description && h('div', { class: 'card-description', style: { marginTop: '0.375rem' }, text: description })),
					actions,
				),
			flush ? body : h('div', { class: 'card-content' }, body),
		);
	}

	function statTile({ label, iconName, value, valueText, chip, caption, spark }) {
		return h(
			'div',
			{ class: 'card stat' },
			h('div', { class: 'stat-label' }, iconName && icon(iconName), label),
			h('div', { class: 'stat-top' }, h('div', { class: 'stat-value', text: valueText ?? num(value) }), chip),
			spark,
			caption && h('div', { class: 'stat-caption', text: caption }),
		);
	}

	const freshChip = (n) => h('span', { class: n > 0 ? 'chip chip-sm chip-primary' : 'chip chip-sm', title: `Created in the last ${W} days` }, `+${num(n)} in ${W} days`);

	function notice(text, title) {
		return h('div', { class: 'notice', role: 'status' }, icon('triangle-alert'), h('div', null, title && h('strong', { style: { display: 'block' }, text: title }), text));
	}

	const muted = (text) => h('span', { class: 'muted', text });

	function personCell(name, initials, sub) {
		return h('div', { class: 'who cell-min' }, h('span', { class: 'avatar avatar-sm', 'aria-hidden': 'true', text: initials }), h('div', { class: 'who-text' }, h('span', { class: 'truncate', text: name }), sub ? h('span', { class: 'who-sub truncate', text: sub }) : null));
	}

	function groupCell(name, initials, sub) {
		return h('div', { class: 'who cell-min' }, h('span', { class: 'avatar avatar-sm avatar-square', 'aria-hidden': 'true', text: initials }), h('div', { class: 'who-text' }, h('span', { class: 'truncate', text: name }), sub ? h('span', { class: 'who-sub truncate', text: sub }) : null));
	}

	const dateCell = (iso) => (iso ? h('span', { title: dtf.format(new Date(iso)), text: relative(iso) }) : muted('—'));

	const stateChip = (state) =>
		state === 'trash'
			? h('span', { class: 'chip chip-sm chip-destructive' }, icon('trash-2'), 'In trash')
			: state === 'archived'
				? h('span', { class: 'chip chip-sm chip-outline' }, icon('archive'), 'Archived')
				: h('span', { class: 'chip chip-sm chip-primary', text: 'Active' });

	const SANTA = { on: ['Drawn', 'chip-primary'], init: ['Not set up', ''], off: ['Turned off', 'chip-outline'] };
	const santaChip = (status) => h('span', { class: `chip chip-sm ${SANTA[status][1]}` }, status === 'on' ? icon('gift') : null, SANTA[status][0]);

	function dataView(headers, rows) {
		const details = h('details', { class: 'data-view' }, h('summary', null, icon('chevron-right'), 'Show the numbers'));
		details.addEventListener(
			'toggle',
			() => {
				if (!details.open || details.dataset.built) return;
				details.dataset.built = '1';
				details.append(
					h(
						'div',
						{ class: 'data-view-scroll' },
						h(
							'table',
							{ class: 'data' },
							h('thead', null, h('tr', null, headers.map((label, i) => h('th', { class: i ? 'num' : null, scope: 'col', text: label })))),
							h('tbody', null, rows.map((row) => h('tr', null, row.map((cell, i) => h('td', { class: i ? 'num' : null, text: cell }))))),
						),
					),
				);
			},
		);
		return details;
	}

	// --- tables -----------------------------------------------------------------------
	function compare(a, b) {
		if (typeof a === 'number' && typeof b === 'number') return a - b;
		return String(a).localeCompare(String(b), undefined, { sensitivity: 'base', numeric: true });
	}

	/**
	 * Sortable, searchable table with "Show more" paging.
	 * columns: { key, label, align, render(row), sortValue(row), search(row), title, sortable }
	 */
	function dataTable({ columns, rows, sort, pageSize = 25, search = true, noun = ['row', 'rows'], empty = 'Nothing to show.', onRow }) {
		if (!rows.length) return h('div', { class: 'empty', text: empty });
		const searchable = search && rows.length > 5;
		const haystack = searchable ? rows.map((r) => columns.map((c) => (c.search ? c.search(r) : typeof r[c.key] === 'string' ? r[c.key] : '')).join(' ').toLowerCase()) : [];
		let query = '';
		let sortKey = sort?.key ?? null;
		let sortDir = sort?.dir ?? 'desc';
		let shown = pageSize;

		const count = h('span', { class: 'table-count' });
		const input = searchable
			? h('input', {
					class: 'input',
					type: 'search',
					placeholder: 'Search…',
					'aria-label': `Search ${noun[1]}`,
					oninput: (e) => {
						query = e.target.value.trim().toLowerCase();
						shown = pageSize;
						draw();
					},
				})
			: null;
		const thead = h('thead');
		const tbody = h('tbody');
		const footer = h('div', { class: 'table-footer' });

		function draw() {
			let list = rows.map((row, i) => ({ row, i }));
			if (query) list = list.filter(({ i }) => haystack[i].includes(query));
			if (sortKey) {
				const col = columns.find((c) => c.key === sortKey);
				const value = col.sortValue ?? ((row) => row[col.key]);
				const dir = sortDir === 'asc' ? 1 : -1;
				list.sort((a, b) => {
					const va = value(a.row);
					const vb = value(b.row);
					if (va == null || vb == null) return (va == null) - (vb == null) || a.i - b.i;
					return compare(va, vb) * dir || a.i - b.i;
				});
			}

			thead.replaceChildren(
				h(
					'tr',
					null,
					columns.map((c) => {
						const th = h('th', { class: c.align === 'right' ? 'num' : null, scope: 'col', title: c.title });
						if (c.sortable === false) {
							th.append(c.label);
							return th;
						}
						if (sortKey === c.key) th.setAttribute('aria-sort', sortDir === 'asc' ? 'ascending' : 'descending');
						th.append(
							h(
								'button',
								{
									class: 'sort',
									type: 'button',
									onclick: () => {
										if (sortKey === c.key) sortDir = sortDir === 'asc' ? 'desc' : 'asc';
										else {
											sortKey = c.key;
											sortDir = c.align === 'right' || c.key === 'createdAt' ? 'desc' : 'asc';
										}
										draw();
									},
								},
								c.label,
								icon('chevron-down'),
							),
						);
						return th;
					}),
				),
			);

			const visible = list.slice(0, shown);
			tbody.replaceChildren(
				...visible.map(({ row }) =>
					h(
						'tr',
						{
							class: onRow ? 'clickable' : null,
							tabindex: onRow ? '0' : null,
							onclick: onRow ? () => onRow(row) : null,
							onkeydown: onRow
								? (e) => {
										if (e.key === 'Enter') onRow(row);
									}
								: null,
						},
						columns.map((c) => h('td', { class: c.align === 'right' ? 'num' : null }, c.render ? c.render(row) : c.align === 'right' ? num(row[c.key]) : String(row[c.key] ?? ''))),
					),
				),
			);
			if (!visible.length) tbody.replaceChildren(h('tr', null, h('td', { class: 'empty', colspan: String(columns.length), text: 'No matches.' })));

			count.textContent = query ? `${num(list.length)} of ${num(rows.length)} ${noun[1]}` : `${num(rows.length)} ${plural(rows.length, noun[0], noun[1])}`;
			footer.hidden = list.length <= shown;
			footer.replaceChildren(
				h(
					'button',
					{
						class: 'btn btn-ghost btn-sm',
						type: 'button',
						onclick: () => {
							shown += pageSize;
							draw();
						},
					},
					`Show ${num(Math.min(pageSize, list.length - shown))} more`,
					muted(` of ${num(list.length - shown)} left`),
				),
			);
		}

		draw();
		return h('div', null, searchable ? h('div', { class: 'table-toolbar' }, h('div', { class: 'search' }, icon('search'), input), count) : null, h('div', { class: 'table-wrap' }, h('table', { class: 'data' }, thead, tbody)), footer);
	}

	// --- charts ------------------------------------------------------------------------------
	// Single-series forms only (one emerald hue), per the dataviz rules: thin
	// marks, 4px rounded data-ends on the baseline, recessive grid, a tooltip
	// on every mark and a plain table behind "Show the numbers".

	function niceScale(max, count = 4) {
		if (!(max > 0)) return { top: 1, ticks: [0, 1] };
		const raw = max / count;
		const mag = 10 ** Math.floor(Math.log10(raw));
		const n = raw / mag;
		const step = Math.max(1, (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * mag);
		const top = Math.ceil(max / step) * step;
		const ticks = [];
		for (let v = 0; v <= top + step / 1e6; v += step) ticks.push(v);
		return { top, ticks };
	}

	function roundedTop(x, y, w, height) {
		const r = Math.min(4, w / 2, height);
		return `M${x},${y + height}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + height}Z`;
	}

	function columnChart({ values, xLabels, tooltip, label, height = 190 }) {
		const box = h('div');
		if (!values.some((v) => v > 0)) {
			box.append(h('div', { class: 'chart-empty', text: 'Nothing recorded yet.' }));
			return box;
		}
		responsive(box, (width) => {
			const { top: max, ticks } = niceScale(Math.max(...values));
			const tickText = ticks.map(num);
			const m = { top: 10, right: 4, bottom: 24, left: 12 + Math.max(...tickText.map((t) => t.length)) * 6.5 };
			const pw = Math.max(40, width - m.left - m.right);
			const ph = height - m.top - m.bottom;
			const n = values.length;
			const band = pw / n;
			const barW = Math.max(1, Math.min(28, band * 0.66, band - 2));
			const y = (v) => m.top + ph - (v / max) * ph;
			const base = m.top + ph;
			const chart = s('svg', { class: 'chart', width, height, viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': label });

			ticks.forEach((t, i) => {
				const yy = Math.round(y(t)) + 0.5;
				if (i > 0) chart.append(s('line', { class: 'gridline', x1: m.left, x2: width - m.right, y1: yy, y2: yy }));
				chart.append(s('text', { class: 'tick', x: m.left - 8, y: yy, 'text-anchor': 'end', 'dominant-baseline': 'middle', text: tickText[i] }));
			});

			values.forEach((v, i) => {
				const x0 = m.left + i * band;
				const col = s('g', { class: 'col' }, s('rect', { class: 'hover-band', x: x0, y: m.top, width: band, height: ph }));
				if (v > 0) col.append(s('path', { class: 'bar', d: roundedTop(x0 + (band - barW) / 2, y(v), barW, base - y(v)) }));
				col.append(s('rect', { x: x0, y: 0, width: band, height, fill: 'transparent' }));
				hoverTip(col, () => tooltip(i));
				chart.append(col);
			});
			chart.append(s('line', { class: 'baseline', x1: m.left, x2: width - m.right, y1: base + 0.5, y2: base + 0.5 }));

			const labels = xLabels(Math.max(2, Math.floor(pw / 52)));
			labels.forEach((text, i) => {
				if (text) chart.append(s('text', { class: 'tick', x: m.left + i * band + band / 2, y: height - 6, 'text-anchor': 'middle', text }));
			});
			box.replaceChildren(chart);
		});
		return box;
	}

	function monthTicks(months, maxLabels) {
		const labels = new Array(months.length).fill(null);
		const step = Math.max(1, Math.ceil(months.length / maxLabels));
		months.forEach((key, i) => {
			const [y, m] = key.split('-').map(Number);
			if (step > 6) {
				if (m === 1 && y % Math.ceil(step / 12) === 0) labels[i] = String(y);
			} else if (i % step === 0) {
				const short = monthShortF.format(monthDate(key));
				labels[i] = m === 1 || i === 0 ? `${short} ’${String(y).slice(2)}` : short;
			}
		});
		return labels;
	}

	function weekTicks(weeks, maxLabels) {
		const step = Math.max(1, Math.ceil(weeks.length / maxLabels));
		return weeks.map((w, i) => ((weeks.length - 1 - i) % step === 0 ? weekF.format(new Date(`${w.start}T00:00:00Z`)) : null));
	}

	function sparkline(values, months, noun) {
		const box = h('div');
		if (values.length < 2) return box;
		responsive(box, (width) => {
			const height = 40;
			const n = values.length;
			const max = Math.max(1, ...values);
			const x = (i) => (i / (n - 1)) * width;
			const y = (v) => 3 + (1 - v / max) * (height - 6);
			const line = values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
			const dot = s('circle', { class: 'spark-dot', r: 3.5, cx: -20, cy: -20 });
			const chart = s('svg', { class: 'sparkline', width, height, viewBox: `0 0 ${width} ${height}`, 'aria-hidden': 'true' }, s('path', { class: 'spark-area', d: `${line}L${width},${height}L0,${height}Z` }), s('path', { class: 'spark-line', d: line }), dot);
			chart.addEventListener('pointermove', (e) => {
				const r = chart.getBoundingClientRect();
				const i = Math.max(0, Math.min(n - 1, Math.round(((e.clientX - r.left) / r.width) * (n - 1))));
				dot.setAttribute('cx', x(i).toFixed(1));
				dot.setAttribute('cy', y(values[i]).toFixed(1));
				showTip({ title: monthLong(months[i]), rows: [[`Total ${noun}`, num(values[i])]] }, e.clientX, e.clientY);
			});
			chart.addEventListener('pointerleave', () => {
				dot.setAttribute('cx', '-20');
				hideTip();
			});
			box.replaceChildren(chart);
		});
		return box;
	}

	/** Bars on one baseline. scale 'total' = share of a whole (meter list); 'max' = ranked against the largest. */
	function barList(rows, { total = null, unit = 'Count' } = {}) {
		if (!rows.length) return h('div', { class: 'chart-empty', text: 'Nothing recorded yet.' });
		const max = Math.max(1, ...rows.map((r) => r.value));
		return h(
			'div',
			{ class: 'bars' },
			rows.map((r) => {
				const share = total ? r.value / total : r.value / max;
				const row = h(
					'div',
					{ class: 'bar-row' },
					h('div', { class: 'bar-label' }, h('span', { class: 'truncate', text: r.label }), r.sub ? h('span', { class: 'sub', text: r.sub }) : null),
					h('div', { class: 'bar-track' }, h('div', { class: 'bar-fill', style: { width: `${Math.max(0, Math.min(1, share)) * 100}%`, minWidth: r.value > 0 ? '' : '0' } })),
					h('div', { class: 'bar-value' }, num(r.value), total ? muted(` · ${pct(r.value, total)}`) : null),
				);
				hoverTip(row, () => ({ title: r.label, rows: [[unit, num(r.value)], ...(total ? [['Share', pctFine(r.value, total)]] : [])] }));
				return row;
			}),
		);
	}

	function segmentedBar(parts) {
		const total = parts.reduce((sum, p) => sum + p.value, 0);
		if (!total) return h('div', { class: 'chart-empty', text: 'No active items yet.' });
		const bar = h(
			'div',
			{ class: 'segbar', role: 'img', 'aria-label': parts.map((p) => `${p.label}: ${num(p.value)} (${pct(p.value, total)})`).join(', ') },
			parts
				.filter((p) => p.value > 0)
				.map((p) => {
					const seg = h('div', { class: `seg seg-${p.key}`, style: { flex: `${p.value} 1 0` } }, p.value / total >= 0.07 ? pct(p.value, total) : '');
					hoverTip(seg, () => ({ title: p.label, rows: [['Items', num(p.value)], ['Share', pctFine(p.value, total)]] }));
					return seg;
				}),
		);
		const legend = h(
			'div',
			{ class: 'legend' },
			parts.map((p) => h('span', { class: 'legend-item' }, h('span', { class: `swatch seg-${p.key}` }), icon(p.icon), p.label, h('strong', { text: num(p.value) }))),
		);
		return h('div', null, bar, legend);
	}

	function cumulative(key) {
		let running = data.growth.undated[key] ?? 0;
		return data.growth.series[key].map((v) => (running += v));
	}

	// --- graph hand-off -----------------------------------------------------------------
	let graphApi = null;
	const focusGraph = (kind, id) => {
		if (!graphApi) return;
		document.getElementById('connections')?.scrollIntoView({ block: 'start' });
		graphApi.focus(kind, id);
	};

	// Shared columns.
	const rankColumn = { key: 'rank', label: '#', align: 'right', sortable: false, render: (r) => muted(String(r.rank)) };
	const personColumn = { key: 'name', label: 'Person', render: (r) => personCell(r.name, r.initials, r.email), search: (r) => `${r.name} ${r.email ?? ''}` };
	const groupColumn = { key: 'name', label: 'Group', render: (r) => groupCell(r.name, r.initials, r.creator ? `Created by ${r.creator}` : null), search: (r) => `${r.name} ${r.creator ?? ''}` };
	const ranked = (rows) => rows.map((r, i) => ({ ...r, rank: i + 1 }));

	// --- sections -------------------------------------------------------------------------
	function renderOverview() {
		const t = data.totals;
		const months = data.growth.months;
		const tile = (label, iconName, key, totals, caption) => statTile({ label, iconName, value: totals.total, chip: freshChip(totals.new), spark: sparkline(cumulative(key), months, label.toLowerCase()), caption });
		const email = t.pendingEmail == null ? 'email invites unavailable' : `${num(t.pendingEmail)} by email`;
		return [
			h(
				'div',
				{ class: 'grid grid-tiles' },
				tile('Users', 'user-round', 'users', t.users, `${num(t.memberships)} group memberships`),
				tile('Items', 'gift', 'items', t.items, `${num(t.items.active)} active · ${num(t.items.archived)} archived · ${num(t.items.trash)} in trash`),
				tile('Lists', 'clipboard-list', 'lists', t.lists, 'Custom lists; Default lists not counted'),
				tile('Separate lists', 'baby', 'separateLists', t.separateLists, 'Child lists that show as their own person'),
				tile('Groups', 'users', 'groups', t.groups, `${num(data.invites.secretSanta.on)} with Secret Santa drawn`),
			),
			h(
				'div',
				{ class: 'grid grid-tiles' },
				statTile({ label: 'Accepted memberships', iconName: 'user-plus', value: t.memberships, caption: 'Each person counted once per group they joined' }),
				statTile({ label: 'Pending invites', iconName: 'mail', value: t.pendingInApp + (t.pendingEmail ?? 0), caption: `${num(t.pendingInApp)} in the app · ${email}` }),
				statTile({ label: 'Shopping-list items', iconName: 'shopping-bag', value: t.shoppingItems, caption: 'Off-list gifts people track for others; counted, never listed' }),
				data.active.available ? statTile({ label: 'Active in 30 days', iconName: 'activity', value: data.active.active30, caption: `${pct(data.active.active30, t.users.total)} of users signed in or did something` }) : null,
			),
		];
	}

	function renderNewUsers() {
		const rows = data.newUsers;
		const columns = [
			personColumn,
			{ key: 'createdAt', label: 'Joined', render: (r) => dateCell(r.createdAt) },
			{ key: 'lastSeen', label: 'Last seen', title: 'The later of their last sign-in and their latest activity-feed event', render: (r) => dateCell(r.lastSeen) },
			meta.authAvailable && {
				key: 'provider',
				label: 'Sign-in',
				render: (r) => h('div', { class: 'chips' }, h('span', { class: 'chip chip-sm chip-outline', text: r.provider ?? 'Unknown' }), r.confirmed === false ? h('span', { class: 'chip chip-sm chip-festive', text: 'Unconfirmed' }) : null),
			},
			{ key: 'items', label: 'Items', align: 'right' },
			{ key: 'groups', label: 'Groups', align: 'right' },
		].filter(Boolean);
		return card(
			{ title: `${num(rows.length)} new ${plural(rows.length, 'user', 'users')}`, description: `Signed up since ${df.format(new Date(meta.windowStart))}. Click someone to find them in the connections graph.`, flush: true },
			dataTable({ columns, rows, sort: { key: 'createdAt', dir: 'desc' }, noun: ['user', 'users'], empty: `Nobody signed up in the last ${W} days.`, onRow: (r) => focusGraph('person', r.id) }),
		);
	}

	function renderNewItems() {
		const rows = data.newItems;
		const columns = [
			{
				key: 'name',
				label: 'Item',
				render: (r) => h('div', { class: 'who-text cell-wide' }, h('span', { class: 'truncate', title: r.name, text: r.name }), r.domains.length ? h('span', { class: 'who-sub truncate', text: r.domains.join(', ') }) : null),
				search: (r) => `${r.name} ${r.owner} ${r.domains.join(' ')} ${r.lists.map((l) => l.name).join(' ')}`,
			},
			{ key: 'owner', label: 'Owner', render: (r) => personCell(r.owner, r.ownerInitials) },
			{
				key: 'lists',
				label: 'Lists',
				sortValue: (r) => r.lists.length,
				render: (r) =>
					r.lists.length
						? h('div', { class: 'chips' }, r.lists.map((l) => h('span', { class: l.separate ? 'chip chip-sm chip-primary' : 'chip chip-sm', title: l.separate ? 'Separate (child) list' : null }, l.separate ? icon('baby') : null, l.name)))
						: muted('—'),
			},
			meta.imagesAvailable && { key: 'photos', label: 'Photos', align: 'right' },
			{ key: 'state', label: 'State', sortValue: (r) => ({ active: 0, archived: 1, trash: 2 })[r.state], render: (r) => stateChip(r.state) },
			{ key: 'createdAt', label: 'Added', render: (r) => dateCell(r.createdAt) },
		].filter(Boolean);
		return card(
			{ title: `${num(rows.length)} new ${plural(rows.length, 'item', 'items')}`, description: 'Lists column leaves out the Default list. Click an item to find its owner in the connections graph.', flush: true },
			dataTable({ columns, rows, sort: { key: 'createdAt', dir: 'desc' }, noun: ['item', 'items'], empty: `No items were added in the last ${W} days.`, onRow: (r) => focusGraph('person', r.ownerId) }),
		);
	}

	function renderNewGroups() {
		const rows = data.newGroups;
		const columns = [
			groupColumn,
			{ key: 'members', label: 'Members', align: 'right' },
			{ key: 'pending', label: 'Pending invites', align: 'right', title: 'In-app and email invites not yet accepted' },
			{ key: 'separateLists', label: 'Separate lists', align: 'right' },
			{ key: 'secretSanta', label: 'Secret Santa', sortValue: (r) => ({ on: 0, init: 1, off: 2 })[r.secretSanta], render: (r) => santaChip(r.secretSanta) },
			{ key: 'createdAt', label: 'Created', render: (r) => dateCell(r.createdAt) },
		];
		return card(
			{ title: `${num(rows.length)} new ${plural(rows.length, 'group', 'groups')}`, description: 'Click a group to find it in the connections graph.', flush: true },
			dataTable({ columns, rows, sort: { key: 'createdAt', dir: 'desc' }, noun: ['group', 'groups'], empty: `No groups were created in the last ${W} days.`, onRow: (r) => focusGraph('group', r.id) }),
		);
	}

	function renderConnections() {
		const root = h('div');
		if (!window.GiftGraph) return notice('The graph script did not load.');
		graphApi = window.GiftGraph.create({ h, s, icon, showTip, moveTip, hideTip, num, df, dataTable, groupCell, plural }, root, data.graph);
		return root;
	}

	function renderNetwork() {
		const ins = data.insights;
		const users = data.totals.users.total;
		const communities = ins.list.length
			? h(
					'div',
					{ class: 'communities' },
					ins.list.map((c) =>
						h(
							'button',
							{ class: 'community-row', type: 'button', onclick: () => focusGraph('community', c.index) },
							h('span', { class: 'avatar avatar-muted', text: String(c.index + 1) }),
							h('div', { class: 'who-text' }, h('span', { class: 'truncate', text: `${num(c.size)} people · ${num(c.groups)} ${plural(c.groups, 'group', 'groups')}` }), h('span', { class: 'who-sub truncate', text: `${c.names.join(', ')}${c.size > c.names.length ? ', …' : ''}` })),
							icon('chevron-right', 'muted'),
						),
					),
				)
			: h('div', { class: 'empty', text: 'No two people share a group yet.' });
		return [
			h(
				'div',
				{ class: 'grid grid-tiles' },
				statTile({ label: 'Communities', iconName: 'waypoints', value: ins.communities, caption: 'Separate circles of people linked through shared groups' }),
				statTile({ label: 'Largest community', iconName: 'users', value: ins.largest, caption: `${pct(ins.largest, users)} of all users` }),
				statTile({ label: 'On their own', iconName: 'user-round', value: ins.alone, caption: 'In no group, or only in groups by themselves' }),
				statTile({ label: 'Bridges', iconName: 'share-2', value: ins.bridgeCount, caption: 'People whose leaving would split their community' }),
			),
			h(
				'div',
				{ class: 'grid grid-3' },
				card({ title: 'Communities', description: 'Largest first. Click one to highlight it in the graph.', flush: true }, communities),
				card(
					{ title: 'Most connected', description: 'How many different people each shares a group with.', flush: true },
					dataTable({ columns: [rankColumn, personColumn, { key: 'connections', label: 'People', align: 'right' }, { key: 'groups', label: 'Groups', align: 'right' }], rows: ranked(ins.mostConnected), search: false, pageSize: 10, empty: 'Nobody shares a group yet.', onRow: (r) => focusGraph('person', r.id) }),
				),
				card(
					{ title: 'Bridges', description: 'Without one of these people, their community would fall into separate parts.', flush: true },
					dataTable({
						columns: [personColumn, { key: 'parts', label: 'Parts', align: 'right', title: 'How many separate parts would be left' }, { key: 'groups', label: 'Groups', align: 'right' }],
						rows: ins.bridges,
						search: false,
						pageSize: 15,
						empty: 'No single person holds a community together.',
						onRow: (r) => focusGraph('person', r.id),
					}),
				),
			),
		];
	}

	function renderGrowth() {
		const g = data.growth;
		const charts = [
			['users', 'New users per month', 'users'],
			['items', 'New items per month', 'items'],
			['groups', 'New groups per month', 'groups'],
		].map(([key, title, noun]) => {
			const values = g.series[key];
			const running = cumulative(key);
			const total = running[running.length - 1] ?? 0;
			const peak = values.indexOf(Math.max(...values));
			return card(
				{ title, description: total ? `${num(total)} in total · busiest: ${monthLong(g.months[peak])} (${num(values[peak])})` : `No ${noun} yet.` },
				columnChart({
					values,
					xLabels: (max) => monthTicks(g.months, max),
					tooltip: (i) => ({ title: monthLong(g.months[i]), rows: [[`New ${noun}`, num(values[i])], ['Total by month end', num(running[i])]] }),
					label: `${title}, ${monthLong(g.months[0])} to ${monthLong(g.months[g.months.length - 1])}`,
				}),
				g.undated[key] ? h('p', { class: 'chart-note', text: `${num(g.undated[key])} without a creation date are counted in the totals only.` }) : null,
				dataView(['Month', 'New', 'Total'], g.months.map((m, i) => [monthLong(m), num(values[i]), num(running[i])]).reverse()),
			);
		});
		return h('div', { class: 'grid grid-3' }, charts);
	}

	function renderActive() {
		const a = data.active;
		if (!a.available) return notice('Neither Supabase Auth nor the activity feed could be read, so there is nothing to show here.');
		const users = data.totals.users.total;
		const parts = [
			h(
				'div',
				{ class: 'grid grid-tiles' },
				statTile({ label: 'Active in the last 30 days', iconName: 'activity', value: a.active30, caption: `${pct(a.active30, users)} of users` }),
				statTile({ label: 'Active in the last 7 days', iconName: 'clock', value: a.active7, caption: `${pct(a.active7, users)} of users` }),
				statTile({ label: a.buckets[4].label, iconName: 'user-round', value: a.buckets[4].count, caption: `${pct(a.buckets[4].count, users)} of users` }),
			),
			h(
				'div',
				{ class: 'grid grid-2' },
				card(
					{ title: 'Last seen', description: a.authAvailable ? "The later of each person's last sign-in and their latest activity-feed event." : 'From activity-feed events only, because Supabase Auth could not be read.' },
					barList(a.buckets.map((b) => ({ label: b.label, value: b.count })), { total: users, unit: 'People' }),
				),
				a.authAvailable
					? card({ title: 'Sign-up method', description: 'How each account signs in, from Supabase Auth.' }, barList(a.providers.map((p) => ({ label: p.label, value: p.count })), { total: users, unit: 'People' }))
					: card({ title: 'Sign-up method' }, h('div', { class: 'chart-empty', text: 'Supabase Auth could not be read.' })),
			),
		];
		if (a.activityAvailable) {
			const weeks = a.weeks;
			parts.push(
				card(
					{ title: 'Activity per week', description: 'Activity-feed events over the last 26 weeks: items added or edited, people joining groups, and so on.' },
					columnChart({
						values: weeks.map((w) => w.total),
						xLabels: (max) => weekTicks(weeks, max),
						tooltip: (i) => ({
							title: `Week of ${weekF.format(new Date(`${weeks[i].start}T00:00:00Z`))}`,
							rows: [['Events', num(weeks[i].total)], ...Object.entries(weeks[i].byType).sort((x, y) => y[1] - x[1]).map(([type, n]) => [a.types[type] ?? type, num(n)])],
						}),
						label: 'Activity-feed events per week for the last 26 weeks',
					}),
					dataView(['Week of', 'Events'], weeks.map((w) => [weekF.format(new Date(`${w.start}T00:00:00Z`)), num(w.total)]).reverse()),
				),
			);
		}
		return parts;
	}

	function renderGifting() {
		const g = data.gifting;
		const claimed = g.planned + g.purchased;
		return [
			h(
				'div',
				{ class: 'grid grid-tiles' },
				statTile({ label: 'Active wishlist items', iconName: 'gift', value: g.activeItems, caption: 'Not archived and not in the trash' }),
				statTile({ label: 'Claimed', iconName: 'clock', valueText: pct(claimed, g.activeItems), caption: `${num(claimed)} planned or purchased` }),
				statTile({ label: 'Purchased', iconName: 'check', value: g.purchased, caption: `${pct(g.purchased, g.activeItems)} of active items` }),
			),
			h(
				'div',
				{ class: 'grid grid-2' },
				card(
					{ title: 'Claim status', description: 'Only how many: who claimed what is never read.' },
					segmentedBar([
						{ key: 'available', label: 'Available', value: g.available, icon: 'gift' },
						{ key: 'planned', label: 'Planned', value: g.planned, icon: 'clock' },
						{ key: 'purchased', label: 'Purchased', value: g.purchased, icon: 'check' },
					]),
				),
				card(
					{ title: 'Item details', description: 'Share of active items with each detail filled in.' },
					barList([g.withPhotos != null ? { label: 'Has photos', value: g.withPhotos } : null, { label: 'Has a link', value: g.withLinks }].filter(Boolean), { total: g.activeItems, unit: 'Items' }),
				),
			),
			card(
				{ title: 'Top stores linked', description: `${num(g.itemsWithDomains)} of ${num(g.activeItems)} active items link to a website.` },
				barList(g.domains.map((d) => ({ label: d.domain, value: d.count })), { unit: 'Items' }),
			),
		];
	}

	function renderLeaderboards() {
		const l = data.leaderboards;
		const board = (title, description, rows, valueLabel) =>
			card({ title, description, flush: true }, dataTable({ columns: [rankColumn, personColumn, { key: 'value', label: valueLabel, align: 'right' }], rows: ranked(rows), search: false, pageSize: 10, empty: 'Nobody yet.', onRow: (r) => focusGraph('person', r.id) }));
		return h(
			'div',
			{ class: 'grid grid-2' },
			board('Most items', 'Active wishlist items.', l.byItems, 'Items'),
			board('Most groups', 'Groups they are an accepted member of.', l.byGroups, 'Groups'),
			board('Most connected', 'Different people they share a group with.', l.byConnections, 'People'),
			card(
				{ title: 'Largest groups', description: 'Accepted members.', flush: true },
				dataTable({
					columns: [rankColumn, { key: 'name', label: 'Group', render: (r) => groupCell(r.name, r.initials, r.owners.length ? `${plural(r.owners.length, 'Owner', 'Owners')}: ${r.owners.join(', ')}` : 'No owner') }, { key: 'members', label: 'Members', align: 'right' }, { key: 'pending', label: 'Pending', align: 'right' }],
					rows: ranked(l.largestGroups),
					search: false,
					pageSize: 10,
					empty: 'No groups yet.',
					onRow: (r) => focusGraph('group', r.id),
				}),
			),
		);
	}

	function renderAdoption() {
		const a = data.adoption;
		return card({ title: 'Settings people use', description: `Share of all ${num(a.users)} users. Lists, Archive, Trash and Snowfall are off by default; the Feed and both email types are on.` }, barList(a.features.map((f) => ({ label: f.label, sub: f.description, value: f.count })), { total: a.users, unit: 'People' }));
	}

	function renderInvites() {
		const v = data.invites;
		return [
			h(
				'div',
				{ class: 'grid grid-tiles' },
				statTile({ label: 'Pending in-app invites', iconName: 'user-plus', value: v.pendingInApp, caption: "People with accounts who haven't accepted yet" }),
				statTile({ label: 'Pending email invites', iconName: 'mail', valueText: v.pendingEmail == null ? '—' : num(v.pendingEmail), caption: v.pendingEmail == null ? 'Could not be read' : 'Invited by email, no account yet (addresses are not read)' }),
				statTile({ label: 'Invite links on', iconName: 'link', value: v.inviteLinkGroups, caption: `${pct(v.inviteLinkGroups, v.groups)} of ${num(v.groups)} groups` }),
				statTile({ label: 'Secret Santa drawn', iconName: 'gift', value: v.secretSanta.on, caption: `${pct(v.secretSanta.on, v.groups)} of groups` }),
			),
			h(
				'div',
				{ class: 'grid grid-2' },
				card(
					{ title: 'Secret Santa status', description: "Only each group's status is read, never the drawing." },
					barList(
						[
							{ label: 'Drawn', value: v.secretSanta.on },
							{ label: 'Not set up', value: v.secretSanta.init },
							{ label: 'Turned off', value: v.secretSanta.off },
						],
						{ total: v.groups, unit: 'Groups' },
					),
				),
				card(
					{ title: 'Most pending invites', description: 'Groups with the most unanswered invites.', flush: true },
					dataTable({
						columns: [groupColumn, { key: 'inApp', label: 'In app', align: 'right' }, { key: 'email', label: 'By email', align: 'right' }, { key: 'members', label: 'Members', align: 'right' }],
						rows: v.mostPending,
						search: false,
						pageSize: 10,
						empty: 'No pending invites.',
						onRow: (r) => focusGraph('group', r.id),
					}),
				),
			),
			card(
				{ title: 'Secret Santa exchanges', description: 'Groups that have drawn names, by exchange date.', flush: true },
				dataTable({
					columns: [
						groupColumn,
						{ key: 'exchange', label: 'Exchange', render: (r) => (r.exchange ? r.exchange : muted('—')) },
						{ key: 'date', label: 'Date', sortValue: (r) => Date.parse(r.date) || null, render: (r) => (r.date ? exchangeDate(r.date) : muted('—')) },
						{ key: 'members', label: 'Members', align: 'right' },
					],
					rows: v.drawn,
					sort: { key: 'date', dir: 'asc' },
					pageSize: 10,
					noun: ['group', 'groups'],
					empty: 'No group has drawn names yet.',
					onRow: (r) => focusGraph('group', r.id),
				}),
			),
		];
	}

	function healthTable(check) {
		const rows = check.rows;
		const extra = (key, label) => (rows.length && key in rows[0] ? { key, label, align: 'right' } : null);
		let columns;
		let onRow = null;
		if (check.kind === 'people') {
			columns = [personColumn, { key: 'createdAt', label: 'Joined', render: (r) => dateCell(r.createdAt) }, extra('items', 'Items'), extra('groups', 'Groups'), extra('pending', 'Pending invites')];
			onRow = (r) => focusGraph('person', r.id);
		} else if (check.kind === 'groups') {
			columns = [
				groupColumn,
				rows.length && 'member' in rows[0] ? { key: 'member', label: 'Only member', render: (r) => r.member } : null,
				{ key: 'members', label: 'Members', align: 'right' },
				{ key: 'pending', label: 'Pending invites', align: 'right' },
				{ key: 'createdAt', label: 'Created', render: (r) => dateCell(r.createdAt) },
			];
			onRow = (r) => focusGraph('group', r.id);
		} else if (check.kind === 'lists') {
			columns = [
				{
					key: 'name',
					label: 'List',
					render: (r) => h('div', { class: 'chips', style: { alignItems: 'center' } }, h('span', { text: r.name }), r.isDefault ? h('span', { class: 'chip chip-sm chip-outline', text: 'Default' }) : null, r.separate ? h('span', { class: 'chip chip-sm chip-primary' }, icon('baby'), 'Separate') : null),
					search: (r) => `${r.name} ${r.owner}`,
				},
				{ key: 'owner', label: 'Owner', render: (r) => personCell(r.owner, r.ownerInitials) },
				{ key: 'createdAt', label: 'Created', render: (r) => dateCell(r.createdAt) },
			];
		} else {
			columns = [
				{ key: 'name', label: 'Item', render: (r) => h('span', { class: 'truncate', title: r.name, text: r.name }), search: (r) => `${r.name} ${r.owner}` },
				{ key: 'owner', label: 'Owner', render: (r) => personCell(r.owner, r.ownerInitials) },
				{ key: 'createdAt', label: 'Added', render: (r) => dateCell(r.createdAt) },
			];
			onRow = (r) => focusGraph('person', r.ownerId);
		}
		return dataTable({ columns: columns.filter(Boolean), rows, pageSize: 25, noun: ['row', 'rows'], onRow });
	}

	function renderHealth() {
		return h(
			'div',
			{ class: 'checks' },
			data.health.map((c) => {
				const status = !c.available
					? h('span', { class: 'chip chip-sm chip-outline', text: 'Unavailable' })
					: c.count === 0
						? h('span', { class: 'chip chip-sm chip-primary' }, icon('check'), 'All clear')
						: h('span', { class: 'chip chip-sm chip-festive', text: num(c.count) });
				const summary = h('summary', null, icon('chevron-right', 'chev'), h('div', { class: 'check-text' }, h('span', { class: 'check-title', text: c.label }), h('span', { class: 'check-desc', text: c.available ? c.description : 'Needs Supabase Auth, which could not be read.' })), status);
				const details = h('details', { class: 'check' }, summary);
				if (c.available && c.count > 0) {
					details.addEventListener('toggle', () => {
						if (!details.open || details.dataset.built) return;
						details.dataset.built = '1';
						details.append(h('div', { class: 'check-body' }, healthTable(c), c.count > c.rows.length ? h('p', { class: 'chart-note', style: { padding: '0 1rem 1rem' }, text: `Showing the newest ${num(c.rows.length)} of ${num(c.count)}.` }) : null));
					});
				} else {
					summary.addEventListener('click', (e) => e.preventDefault());
					summary.style.cursor = 'default';
				}
				return details;
			}),
		);
	}

	// --- page --------------------------------------------------------------------------------
	const SECTIONS = [
		{ id: 'overview', title: 'Overview', icon: 'layout-dashboard', render: renderOverview, description: `Totals for the whole database. Chips count what was created in the last ${W} days; sparklines show the running total by month.` },
		{ id: 'new-users', title: 'New users', icon: 'user-plus', render: renderNewUsers, description: `People who signed up in the last ${W} days.` },
		{ id: 'new-items', title: 'New items', icon: 'gift', render: renderNewItems, description: `Wishlist items added in the last ${W} days. Private shopping-list items are never listed.` },
		{ id: 'new-groups', title: 'New groups', icon: 'users', render: renderNewGroups, description: `Groups created in the last ${W} days.` },
		{ id: 'connections', title: 'Connections', icon: 'share-2', render: renderConnections, description: 'How people connect through their groups. Each person links to the groups they belong to; "People only" links people who share a group instead.' },
		{ id: 'network', title: 'Network insights', icon: 'waypoints', render: renderNetwork, description: 'Communities, the most-connected people, and the people holding communities together.' },
		{ id: 'growth', title: 'Growth', icon: 'trending-up', render: renderGrowth, description: 'New users, items and groups per month since the first record.' },
		{ id: 'active', title: 'Active users', icon: 'activity', render: renderActive, description: 'How recently people used Giftamizer.' },
		{ id: 'gifting', title: 'Gifting', icon: 'shopping-bag', render: renderGifting, description: 'How active wishlist items are being claimed, and where they link to.' },
		{ id: 'leaderboards', title: 'Leaderboards', icon: 'trophy', render: renderLeaderboards, description: 'The busiest people and the largest groups.' },
		{ id: 'adoption', title: 'Feature adoption', icon: 'toggle-right', render: renderAdoption, description: 'Which optional settings people turn on or off.' },
		{ id: 'invites', title: 'Invites & Secret Santa', icon: 'mail', render: renderInvites, description: 'Unanswered invites, invite links and Secret Santa.' },
		{ id: 'health', title: 'Data health', icon: 'heart-pulse', render: renderHealth, description: 'Things that may need attention. Open a check to see the rows behind it.' },
	];
	const NAV_GROUPS = [
		['Summary', ['overview', 'new-users', 'new-items', 'new-groups']],
		['People', ['connections', 'network']],
		['Trends', ['growth', 'active', 'gifting', 'leaderboards']],
		['Settings & health', ['adoption', 'invites', 'health']],
	];

	// Theme: same light / dark / system behaviour as src/components/theme/ThemeProvider.tsx.
	const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
	const themeListeners = [];
	function getTheme() {
		try {
			const stored = localStorage.getItem(THEME_KEY);
			if (stored === 'light' || stored === 'dark' || stored === 'system') return stored;
		} catch {
			// storage unavailable (some browsers block it for local files)
		}
		return 'system';
	}
	function setTheme(theme) {
		try {
			localStorage.setItem(THEME_KEY, theme);
		} catch {
			// not persisted; still applied below
		}
		document.documentElement.classList.toggle('dark', theme === 'dark' || (theme === 'system' && darkQuery.matches));
		themeListeners.forEach((fn) => fn(theme));
		currentTheme = theme;
	}
	let currentTheme = getTheme();
	darkQuery.addEventListener('change', () => {
		if (currentTheme === 'system') document.documentElement.classList.toggle('dark', darkQuery.matches);
	});

	function themeToggle() {
		const options = [
			['light', 'sun', 'Light'],
			['dark', 'moon', 'Dark'],
			['system', 'monitor', 'System'],
		];
		const buttons = options.map(([value, iconName, label]) => h('button', { type: 'button', title: label, 'aria-pressed': String(currentTheme === value), onclick: () => setTheme(value) }, icon(iconName), h('span', { class: 'label', text: label })));
		themeListeners.push((theme) => buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(options[i][0] === theme))));
		return h('div', { class: 'segmented theme-toggle', role: 'group', 'aria-label': 'Theme' }, buttons);
	}

	function renderShell() {
		const generated = new Date(meta.generatedAt);
		const navLinks = [];
		const header = h(
			'header',
			{ class: 'app-header' },
			h('a', { class: 'brand', href: '#overview' }, giftLogo(), h('span', { class: 'brand-name', text: 'Giftamizer' })),
			h('span', { class: 'chip chip-sm chip-primary', text: 'Database report' }),
			h('div', { class: 'header-spacer' }),
			h('div', { class: 'header-meta' }, icon('database'), h('span', { text: meta.source || 'Supabase' }), h('span', { 'aria-hidden': 'true', text: '·' }), h('span', { text: `Generated ${dtf.format(generated)}` })),
			themeToggle(),
		);
		const titleOf = (id) => SECTIONS.find((sec) => sec.id === id);
		const sidebar = h(
			'aside',
			{ class: 'sidebar', 'aria-label': 'Report sections' },
			NAV_GROUPS.map(([heading, ids]) =>
				h(
					'nav',
					{ class: 'nav', 'aria-label': heading },
					h('div', { class: 'nav-heading', text: heading }),
					ids.map((id) => {
						const link = h('a', { class: 'nav-row', href: `#${id}` }, icon(titleOf(id).icon), h('span', { class: 'truncate', text: titleOf(id).title }));
						navLinks.push(link);
						return link;
					}),
				),
			),
		);
		const mobileNav = h(
			'nav',
			{ class: 'mobile-nav', 'aria-label': 'Report sections' },
			SECTIONS.map((sec) => {
				const link = h('a', { class: 'chip chip-outline', href: `#${sec.id}`, text: sec.title });
				navLinks.push(link);
				return link;
			}),
		);
		const pageHeader = h(
			'div',
			{ class: 'page-header' },
			h('nav', { class: 'crumbs', 'aria-label': 'Breadcrumb' }, h('span', { text: 'Reports' }), icon('chevron-right'), h('span', { class: 'current', text: 'Database report' })),
			h('div', { class: 'page-actions' }, h('span', { class: 'inline-note', text: `Data as of ${dtf.format(generated)}` }), h('button', { class: 'btn btn-outline btn-sm', type: 'button', onclick: () => window.print() }, icon('printer'), 'Print')),
		);
		const content = h('div', { class: 'content' });
		document.getElementById('app').replaceChildren(header, sidebar, h('main', { class: 'main' }, mobileNav, pageHeader, content));
		return { content, navLinks, mobileNav };
	}

	function scrollSpy(sections, navLinks, mobileNav) {
		let ticking = false;
		let current = null;
		const update = () => {
			ticking = false;
			let id = sections[0].id;
			for (const el of sections) {
				if (el.getBoundingClientRect().top - 140 <= 0) id = el.id;
				else break;
			}
			if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) id = sections[sections.length - 1].id;
			if (id === current) return;
			current = id;
			for (const link of navLinks) {
				if (link.getAttribute('href') === `#${id}`) link.setAttribute('aria-current', 'true');
				else link.removeAttribute('aria-current');
			}
			const chip = mobileNav.querySelector('[aria-current="true"]');
			if (chip) mobileNav.scrollTo({ left: chip.offsetLeft - 16 });
		};
		window.addEventListener(
			'scroll',
			() => {
				hideTip();
				if (!ticking) {
					ticking = true;
					requestAnimationFrame(update);
				}
			},
			{ passive: true },
		);
		update();
	}

	function init() {
		const { content, navLinks, mobileNav } = renderShell();
		if (meta.warnings.length) content.append(notice(h('ul', null, meta.warnings.map((w) => h('li', { text: w }))), 'Some data could not be read'));
		const sectionEls = SECTIONS.map((sec) => {
			const el = h('section', { class: 'section', id: sec.id, 'aria-labelledby': `${sec.id}-title` }, h('div', { class: 'section-head' }, h('h2', { id: `${sec.id}-title` }, icon(sec.icon), sec.title), h('p', { text: sec.description })));
			try {
				append(el, [sec.render()]);
			} catch (err) {
				console.error(`The ${sec.id} section failed to draw`, err);
				el.append(notice(`This section could not be drawn (${err.message}).`));
			}
			content.append(el);
			return el;
		});
		scrollSpy(sectionEls, navLinks, mobileNav);
		if (location.hash) document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
	}

	init();
})();
