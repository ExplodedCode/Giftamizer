/* Giftamizer database report: the connections graph.
 *
 * A small force-directed layout in the spirit of d3-force (link springs,
 * Barnes-Hut many-body repulsion, collision, a gentle pull to the centre),
 * drawn in SVG with zoom, pan, node dragging, hover/pin highlighting and
 * search. No dependencies, so the report works offline.
 *
 * Loaded before report.js, which calls GiftGraph.create(R, root, graph)
 * with its DOM helpers (R). All text goes in through textContent.
 */
(() => {
	'use strict';

	const PERSON_R = 10;
	const MAX_PAIRS = 20000; // "People only" edges kept for very dense groups
	const GOLDEN = Math.PI * (3 - Math.sqrt(5));
	const THETA2 = 0.81; // Barnes-Hut accuracy (theta 0.9), as d3
	const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

	// Seeded PRNG (mulberry32) so the layout is the same every time the file is opened.
	function seeded(seed) {
		return () => {
			seed |= 0;
			seed = (seed + 0x6d2b79f5) | 0;
			let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
			t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
	}

	const shorten = (text, max) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);
	const groupSize = (members) => 12 + Math.min(22, Math.sqrt(members) * 3.2);

	function create(R, root, graph) {
		const { h, s, icon, showTip, moveTip, hideTip, num, df, dataTable, groupCell, plural } = R;
		const people = graph.people;
		const groups = graph.groups;
		const rand = seeded(20261129);
		const jiggle = () => (rand() - 0.5) * 1e-6;

		// --- memberships -------------------------------------------------------
		const memberOf = people.map(() => []);
		const pendingOf = people.map(() => []);
		const membersOf = groups.map(() => []);
		const pendingIn = groups.map(() => []);
		const owners = new Set();
		for (const [p, g, role] of graph.links) {
			if (role === 2) {
				pendingOf[p].push(g);
				pendingIn[g].push(p);
			} else {
				memberOf[p].push(g);
				membersOf[g].push(p);
				if (role === 1) owners.add(`${p}:${g}`);
			}
		}
		const personKey = new Map(people.map((p, i) => [p.id, `p${i}`]));
		const groupKey = new Map(groups.map((g, i) => [g.id, `g${i}`]));

		// --- state -------------------------------------------------------------
		const state = { mode: 'groups', pending: false, loners: false };
		const cache = new Map(); // node key -> node; positions survive rebuilds
		let nodes = [];
		let edges = [];
		let nodeByKey = new Map();
		let incident = new Map();
		let focusKey = null;
		let hoverKey = null;
		let focusCommunity = null;
		let truncatedPairs = 0;
		let built = false;
		let autoFit = true;
		let activated = false;
		const view = { x: 0, y: 0, k: 1 };
		const sim = { alpha: 1, alphaMin: 0.002, alphaDecay: 1 - Math.pow(0.002, 1 / 280), alphaTarget: 0, velocityDecay: 0.58 };

		// --- DOM ---------------------------------------------------------------
		const modeButtons = [
			['groups', 'People & groups'],
			['people', 'People only'],
		].map(([mode, label]) => h('button', { type: 'button', 'aria-pressed': String(mode === state.mode), onclick: () => setMode(mode) }, label));
		const datalist = h('datalist', { id: 'graph-search-options' });
		const searchInput = h('input', { class: 'input', type: 'search', placeholder: 'Find a person or group…', 'aria-label': 'Find a person or group', list: 'graph-search-options', autocomplete: 'off' });
		const pendingBox = h('input', { type: 'checkbox', onchange: () => setOption('pending', pendingBox.checked) });
		const lonersBox = h('input', { type: 'checkbox', onchange: () => setOption('loners', lonersBox.checked) });
		const toolbar = h(
			'div',
			{ class: 'graph-toolbar' },
			h('div', { class: 'segmented', role: 'group', 'aria-label': 'Graph view' }, modeButtons),
			h('div', { class: 'search' }, icon('search'), searchInput, datalist),
			h('label', { class: 'check-input' }, pendingBox, 'Pending invites'),
			h('label', { class: 'check-input' }, lonersBox, 'People in no group'),
		);

		const linkLayer = s('g');
		const nodeLayer = s('g');
		const viewport = s('g', null, linkLayer, nodeLayer);
		const svgEl = s('svg', { class: 'graph-svg', role: 'img', 'aria-label': `Graph of ${num(people.length)} people and ${num(groups.length)} groups. Use "View as table" below for the same data as text.` }, viewport);
		const zoomButton = (name, label, onclick) => h('button', { class: 'btn btn-outline btn-icon btn-sm', type: 'button', title: label, 'aria-label': label, onclick }, icon(name));
		const zoomBox = h(
			'div',
			{ class: 'graph-zoom' },
			zoomButton('plus', 'Zoom in', () => zoomBy(1.4)),
			zoomButton('minus', 'Zoom out', () => zoomBy(1 / 1.4)),
			zoomButton('maximize', 'Fit everything', () => {
				clearFocus();
				fitNodes(nodes, true);
			}),
		);
		const HINT = 'Hover to see a circle · click to pin it · drag to move · Ctrl + scroll or pinch to zoom';
		const hint = h('div', { class: 'graph-hint', text: HINT });
		const emptyNote = h('div', { class: 'graph-empty', hidden: true });
		const stage = h('div', { class: 'graph-stage' }, svgEl, zoomBox, hint, emptyNote);
		const legend = h('div', { class: 'graph-legend' });
		const tableView = h('details', { class: 'data-view', style: { margin: 0, padding: '0.75rem 1rem 1rem', borderTop: '1px solid var(--border)' } }, h('summary', null, icon('chevron-right'), 'View as table'));
		root.append(h('div', { class: 'card card-flush' }, toolbar, stage, legend, tableView));

		// --- scene -------------------------------------------------------------
		function nodeFor(key, make) {
			let n = cache.get(key);
			if (!n) {
				n = make();
				n.key = key;
				n.fresh = true;
				n.vx = 0;
				n.vy = 0;
				cache.set(key, n);
			}
			return n;
		}

		function rebuild() {
			const next = [];
			const nextEdges = [];
			truncatedPairs = 0;

			if (state.mode === 'groups') {
				groups.forEach((g, gi) => {
					if (membersOf[gi].length || (state.pending && pendingIn[gi].length)) next.push(nodeFor(`g${gi}`, () => ({ kind: 'group', i: gi })));
				});
				people.forEach((p, pi) => {
					if (memberOf[pi].length || (state.pending && pendingOf[pi].length) || state.loners) next.push(nodeFor(`p${pi}`, () => ({ kind: 'person', i: pi })));
				});
				const present = new Set(next.map((n) => n.key));
				for (const [p, g, role] of graph.links) {
					if (role === 2 && !state.pending) continue;
					if (present.has(`p${p}`) && present.has(`g${g}`)) nextEdges.push({ source: cache.get(`p${p}`), target: cache.get(`g${g}`), role, weight: 1 });
				}
			} else {
				const n = people.length;
				const pairs = new Map();
				for (const members of membersOf) {
					for (let a = 0; a < members.length; a++) {
						for (let b = a + 1; b < members.length; b++) {
							const lo = Math.min(members[a], members[b]);
							const hi = Math.max(members[a], members[b]);
							const key = lo * n + hi;
							pairs.set(key, (pairs.get(key) ?? 0) + 1);
						}
					}
				}
				let list = [...pairs].map(([key, weight]) => [Math.floor(key / n), key % n, weight]);
				if (list.length > MAX_PAIRS) {
					truncatedPairs = list.length;
					list = list.sort((x, y) => y[2] - x[2]).slice(0, MAX_PAIRS);
				}
				people.forEach((p, pi) => {
					if (p.connections > 0 || state.loners) next.push(nodeFor(`p${pi}`, () => ({ kind: 'person', i: pi })));
				});
				for (const [a, b, weight] of list) nextEdges.push({ source: cache.get(`p${a}`), target: cache.get(`p${b}`), role: 0, weight });
			}

			for (const n of next) {
				n.degree = 0;
				n.fx = null;
				n.fy = null;
				if (n.kind === 'group') {
					n.size = groupSize(groups[n.i].members);
					n.r = n.size;
					n.cr = n.size * 1.2 + 3;
					n.charge = -220 - n.size * 4;
				} else {
					n.r = PERSON_R;
					n.cr = PERSON_R + 3;
					n.charge = state.mode === 'groups' ? -60 : -90;
				}
			}
			for (const e of nextEdges) {
				e.source.degree++;
				e.target.degree++;
			}
			for (const e of nextEdges) {
				e.distance = state.mode === 'groups' ? e.target.size + 26 : 40 + 30 / e.weight;
				e.strength = 1 / Math.min(e.source.degree, e.target.degree);
				e.bias = e.source.degree / (e.source.degree + e.target.degree);
			}

			place(next, nextEdges);
			nodes = next;
			edges = nextEdges;
			nodes.forEach((n, i) => (n.index = i));
			nodeByKey = new Map(nodes.map((n) => [n.key, n]));
			incident = new Map(nodes.map((n) => [n, []]));
			for (const e of edges) {
				incident.get(e.source).push(e);
				incident.get(e.target).push(e);
			}
			if (focusKey && !nodeByKey.has(focusKey)) focusKey = null;
			hoverKey = null;

			drawElements();
			drawLegend();
			updateNotes();
			applyFocus();
		}

		// New nodes start next to a neighbour that already has a position, so
		// toggles grow the picture instead of reshuffling it.
		function place(list, edgeList) {
			const neighbour = new Map();
			for (const e of edgeList) {
				if (!neighbour.has(e.source.key)) neighbour.set(e.source.key, e.target);
				if (!neighbour.has(e.target.key)) neighbour.set(e.target.key, e.source);
			}
			let ring = list.filter((n) => !n.fresh).length;
			const spiral = (n) => {
				const i = ring++;
				const radius = 34 * Math.sqrt(i + 0.5);
				n.x = radius * Math.cos(i * GOLDEN);
				n.y = radius * Math.sin(i * GOLDEN);
			};
			for (const n of list) if (n.fresh && n.kind === 'group') spiral(n);
			for (const n of list) if (n.fresh && n.kind === 'group') n.fresh = false;
			for (const n of list) {
				if (!n.fresh) continue;
				const nb = neighbour.get(n.key);
				if (nb && !nb.fresh) {
					const angle = rand() * Math.PI * 2;
					const dist = 28 + rand() * 36;
					n.x = nb.x + Math.cos(angle) * dist;
					n.y = nb.y + Math.sin(angle) * dist;
				} else {
					spiral(n);
				}
				n.fresh = false;
			}
		}

		// --- forces --------------------------------------------------------------
		function tick() {
			sim.alpha += (sim.alphaTarget - sim.alpha) * sim.alphaDecay;
			const alpha = sim.alpha;
			linkForce(alpha);
			manyBody(alpha);
			const pull = (state.mode === 'groups' ? 0.035 : 0.05) * alpha;
			for (const n of nodes) {
				n.vx -= n.x * pull;
				n.vy -= n.y * pull;
			}
			collide();
			for (const n of nodes) {
				if (n.fx != null) {
					n.x = n.fx;
					n.vx = 0;
				} else {
					n.vx *= sim.velocityDecay;
					n.x += n.vx;
				}
				if (n.fy != null) {
					n.y = n.fy;
					n.vy = 0;
				} else {
					n.vy *= sim.velocityDecay;
					n.y += n.vy;
				}
			}
		}

		function linkForce(alpha) {
			for (const e of edges) {
				const a = e.source;
				const b = e.target;
				let x = b.x + b.vx - a.x - a.vx || jiggle();
				let y = b.y + b.vy - a.y - a.vy || jiggle();
				let l = Math.sqrt(x * x + y * y);
				l = ((l - e.distance) / l) * alpha * e.strength;
				x *= l;
				y *= l;
				b.vx -= x * e.bias;
				b.vy -= y * e.bias;
				a.vx += x * (1 - e.bias);
				a.vy += y * (1 - e.bias);
			}
		}

		function manyBody(alpha) {
			if (nodes.length < 2) return;
			let x0 = Infinity;
			let y0 = Infinity;
			let x1 = -Infinity;
			let y1 = -Infinity;
			for (const n of nodes) {
				if (n.x < x0) x0 = n.x;
				if (n.x > x1) x1 = n.x;
				if (n.y < y0) y0 = n.y;
				if (n.y > y1) y1 = n.y;
			}
			const tree = cell(x0, y0, Math.max(x1 - x0, y1 - y0, 1) * 1.0001);
			for (const n of nodes) insert(tree, n, 0);
			summarize(tree);
			for (const n of nodes) push(tree, n, alpha);
		}

		const cell = (x, y, size) => ({ x, y, size, kids: null, body: null, more: null, q: 0, w: 0, cx: 0, cy: 0 });
		const bodies = (c) => (c.body ? (c.more ? [c.body, ...c.more] : [c.body]) : []);

		function insert(c, n, depth) {
			if (!c.kids) {
				if (!c.body) {
					c.body = n;
					return;
				}
				if (depth > 32) {
					(c.more ??= []).push(n); // (near-)coincident nodes share a leaf
					return;
				}
				const old = c.body;
				c.body = null;
				c.kids = [null, null, null, null];
				insertKid(c, old, depth);
			}
			insertKid(c, n, depth);
		}

		function insertKid(c, n, depth) {
			const half = c.size / 2;
			const right = n.x >= c.x + half ? 1 : 0;
			const down = n.y >= c.y + half ? 1 : 0;
			const q = down * 2 + right;
			if (!c.kids[q]) c.kids[q] = cell(c.x + right * half, c.y + down * half, half);
			insert(c.kids[q], n, depth + 1);
		}

		function summarize(c) {
			let q = 0;
			let w = 0;
			let sx = 0;
			let sy = 0;
			if (c.kids) {
				for (const k of c.kids) {
					if (!k) continue;
					summarize(k);
					q += k.q;
					w += k.w;
					sx += k.cx * k.w;
					sy += k.cy * k.w;
				}
			} else {
				for (const n of bodies(c)) {
					const weight = Math.abs(n.charge);
					q += n.charge;
					w += weight;
					sx += n.x * weight;
					sy += n.y * weight;
				}
			}
			c.q = q;
			c.w = w;
			c.cx = w ? sx / w : c.x;
			c.cy = w ? sy / w : c.y;
		}

		function push(c, n, alpha) {
			if (!c.w) return;
			if (c.kids) {
				const dx = c.cx - n.x;
				const dy = c.cy - n.y;
				const l = dx * dx + dy * dy;
				if ((c.size * c.size) / THETA2 < l) {
					repel(n, dx, dy, l, c.q, alpha);
					return;
				}
				for (const k of c.kids) if (k) push(k, n, alpha);
				return;
			}
			for (const m of bodies(c)) {
				if (m === n) continue;
				const dx = m.x - n.x;
				const dy = m.y - n.y;
				repel(n, dx, dy, dx * dx + dy * dy, m.charge, alpha);
			}
		}

		function repel(n, dx, dy, l, charge, alpha) {
			if (dx === 0) {
				dx = jiggle();
				l += dx * dx;
			}
			if (dy === 0) {
				dy = jiggle();
				l += dy * dy;
			}
			if (l < 1) l = Math.sqrt(l);
			const f = (charge * alpha) / l;
			n.vx += dx * f;
			n.vy += dy * f;
		}

		function collide() {
			let maxR = 1;
			for (const n of nodes) if (n.cr > maxR) maxR = n.cr;
			const size = maxR * 2;
			const grid = new Map();
			for (const n of nodes) {
				n.gx = Math.floor((n.x + n.vx) / size);
				n.gy = Math.floor((n.y + n.vy) / size);
				const key = `${n.gx},${n.gy}`;
				const bucket = grid.get(key);
				if (bucket) bucket.push(n);
				else grid.set(key, [n]);
			}
			for (const n of nodes) {
				const xi = n.x + n.vx;
				const yi = n.y + n.vy;
				for (let gx = n.gx - 1; gx <= n.gx + 1; gx++) {
					for (let gy = n.gy - 1; gy <= n.gy + 1; gy++) {
						const bucket = grid.get(`${gx},${gy}`);
						if (!bucket) continue;
						for (const m of bucket) {
							if (m.index <= n.index) continue;
							const r = n.cr + m.cr;
							let x = xi - m.x - m.vx;
							let y = yi - m.y - m.vy;
							let l = x * x + y * y;
							if (l >= r * r) continue;
							if (x === 0) {
								x = jiggle();
								l += x * x;
							}
							if (y === 0) {
								y = jiggle();
								l += y * y;
							}
							l = Math.sqrt(l);
							const f = ((r - l) / l) * 0.7;
							x *= f;
							y *= f;
							const share = (m.cr * m.cr) / (n.cr * n.cr + m.cr * m.cr);
							n.vx += x * share;
							n.vy += y * share;
							m.vx -= x * (1 - share);
							m.vy -= y * (1 - share);
						}
					}
				}
			}
		}

		// --- running ------------------------------------------------------------
		let raf = 0;

		function restart(alpha) {
			sim.alpha = Math.max(sim.alpha, alpha);
			if (reducedMotion() && sim.alphaTarget === 0) {
				const t0 = performance.now();
				while (sim.alpha > sim.alphaMin && performance.now() - t0 < 900) tick();
				if (autoFit) fitNodes(nodes, false);
				draw();
				return;
			}
			if (!raf) raf = requestAnimationFrame(frame);
		}

		function frame() {
			raf = 0;
			const t0 = performance.now();
			let ticks = 0;
			do {
				tick();
				ticks++;
			} while (ticks < 6 && performance.now() - t0 < 10 && sim.alpha > sim.alphaMin);
			if (autoFit) fitNodes(nodes, false, 0.25);
			draw();
			if (sim.alpha > sim.alphaMin || sim.alphaTarget > 0) raf = requestAnimationFrame(frame);
		}

		function start() {
			if (built) return;
			built = true;
			fillSearch();
			rebuild();
			// Settle the first few hundred ms off-screen so it opens calm.
			const t0 = performance.now();
			while (sim.alpha > 0.3 && performance.now() - t0 < 150) tick();
			fitNodes(nodes, false);
			draw();
			restart(0);
		}

		// --- drawing ------------------------------------------------------------
		function drawElements() {
			linkLayer.replaceChildren();
			nodeLayer.replaceChildren();
			for (const e of edges) {
				e.el = s('line', { class: `g-link${e.role === 1 ? ' owner' : e.role === 2 ? ' pending' : ''}` });
				if (e.weight > 1) e.el.style.strokeWidth = String(Math.min(5, 1 + Math.log2(e.weight) * 1.25));
				linkLayer.append(e.el);
			}
			const ordered = [...nodes.filter((n) => n.kind === 'person'), ...nodes.filter((n) => n.kind === 'group')];
			for (const n of ordered) {
				if (!n.el) n.el = nodeElement(n);
				nodeLayer.append(n.el);
			}
			emptyNote.hidden = nodes.length > 0;
			if (!nodes.length) emptyNote.textContent = groups.length ? 'Nobody is connected through a group yet.' : 'There are no groups yet, so there are no connections to draw.';
		}

		function nodeElement(n) {
			if (n.kind === 'person') {
				const p = people[n.i];
				return s(
					'g',
					{ class: 'g-node g-person', 'data-key': n.key },
					s('circle', { r: PERSON_R }),
					s('text', { 'font-size': 8, text: p.initials }),
					s('text', { class: 'g-label g-name', y: PERSON_R + 12, 'text-anchor': 'middle', text: shorten(p.name, 26) }),
				);
			}
			const g = groups[n.i];
			const half = n.size;
			return s(
				'g',
				{ class: 'g-node g-group', 'data-key': n.key },
				s('rect', { x: -half, y: -half, width: half * 2, height: half * 2, rx: (half * 0.32).toFixed(1) }),
				s('text', { class: 'g-initials', 'font-size': (half * 0.62).toFixed(1), text: g.initials }),
				s('text', { class: 'g-label', y: (half + 13).toFixed(1), 'text-anchor': 'middle', text: shorten(g.name, 28) }),
			);
		}

		function drawView() {
			viewport.setAttribute('transform', `translate(${view.x.toFixed(1)},${view.y.toFixed(1)}) scale(${view.k.toFixed(4)})`);
			svgEl.classList.toggle('zoomed-out', view.k < 0.55);
		}

		function draw() {
			drawView();
			for (const e of edges) {
				e.el.setAttribute('x1', e.source.x.toFixed(1));
				e.el.setAttribute('y1', e.source.y.toFixed(1));
				e.el.setAttribute('x2', e.target.x.toFixed(1));
				e.el.setAttribute('y2', e.target.y.toFixed(1));
			}
			for (const n of nodes) n.el.setAttribute('transform', `translate(${n.x.toFixed(1)},${n.y.toFixed(1)})`);
		}

		function drawLegend() {
			const item = (sample, label) => h('span', { class: 'legend-item' }, sample, label);
			const line = (cls) => s('svg', { width: 26, height: 8, 'aria-hidden': 'true' }, s('line', { class: cls, x1: 1, x2: 25, y1: 4, y2: 4 }));
			const person = item(s('svg', { width: 16, height: 16, viewBox: '-8 -8 16 16', 'aria-hidden': 'true' }, s('circle', { r: 7, style: { fill: 'var(--graph-person)' } })), 'Person');
			if (state.mode === 'groups') {
				legend.replaceChildren(
					person,
					item(s('svg', { width: 16, height: 16, viewBox: '-8 -8 16 16', 'aria-hidden': 'true' }, s('rect', { x: -7, y: -7, width: 14, height: 14, rx: 3, style: { fill: 'var(--primary)' } })), 'Group (bigger = more members)'),
					item(line('g-link owner'), 'Owner'),
					item(line('g-link'), 'Member'),
					item(line('g-link pending'), 'Pending invite'),
				);
			} else {
				const thick = line('g-link');
				thick.firstChild.style.strokeWidth = '3.5';
				legend.replaceChildren(person, item(line('g-link'), 'Share a group'), item(thick, 'Share several groups'));
			}
		}

		function updateNotes() {
			pendingBox.disabled = state.mode !== 'groups';
			hint.textContent = truncatedPairs ? `Showing the strongest ${num(MAX_PAIRS)} of ${num(truncatedPairs)} connections · ${HINT}` : HINT;
		}

		// --- focus & highlighting ----------------------------------------------
		function neighbourhood(n) {
			const nodeSet = new Set([n]);
			const edgeSet = new Set();
			const other = (e, x) => (e.source === x ? e.target : e.source);
			if (state.mode === 'groups') {
				const hubs = n.kind === 'group' ? [n] : incident.get(n).map((e) => other(e, n));
				for (const g of hubs) {
					nodeSet.add(g);
					for (const e of incident.get(g)) {
						edgeSet.add(e);
						nodeSet.add(other(e, g));
					}
				}
			} else {
				for (const e of incident.get(n)) {
					edgeSet.add(e);
					nodeSet.add(other(e, n));
				}
			}
			return { nodeSet, edgeSet };
		}

		function communitySet(k) {
			const nodeSet = new Set(nodes.filter((n) => n.kind === 'person' && people[n.i].community === k));
			if (state.mode === 'groups') for (const n of [...nodeSet]) for (const e of incident.get(n)) if (e.role !== 2) nodeSet.add(e.target);
			const edgeSet = new Set(edges.filter((e) => nodeSet.has(e.source) && nodeSet.has(e.target)));
			return { nodeSet, edgeSet };
		}

		function applyFocus() {
			const key = hoverKey ?? focusKey;
			let sets = null;
			if (key && nodeByKey.has(key)) sets = neighbourhood(nodeByKey.get(key));
			else if (focusCommunity != null) sets = communitySet(focusCommunity);
			svgEl.classList.toggle('has-focus', Boolean(sets));
			for (const n of nodes) {
				n.el.classList.toggle('in-focus', Boolean(sets?.nodeSet.has(n)));
				n.el.classList.toggle('is-focus', n.key === key);
			}
			for (const e of edges) e.el.classList.toggle('in-focus', Boolean(sets?.edgeSet.has(e)));
		}

		function clearFocus() {
			focusKey = null;
			focusCommunity = null;
			applyFocus();
		}

		function togglePin(key) {
			focusKey = focusKey === key ? null : key;
			focusCommunity = null;
			applyFocus();
		}

		function nodeTip(n) {
			if (n.kind === 'person') {
				const p = people[n.i];
				const rows = [
					['Groups', num(p.groups)],
					['Connections', num(p.connections)],
					['Active items', num(p.items)],
				];
				if (p.pending) rows.push(['Pending invites', num(p.pending)]);
				return { title: p.name, sub: p.email, rows, note: p.joined ? `Joined ${df.format(new Date(p.joined))}` : null };
			}
			const g = groups[n.i];
			const rows = [['Members', num(g.members)]];
			if (g.pending) rows.push(['Pending invites', num(g.pending)]);
			return {
				title: g.name,
				sub: g.owners.length ? `${plural(g.owners.length, 'Owner', 'Owners')}: ${g.owners.join(', ')}` : 'No owner',
				rows,
				note: g.createdAt ? `Created ${df.format(new Date(g.createdAt))}` : null,
			};
		}

		// --- view: zoom, fit, centre --------------------------------------------
		const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

		function zoomAt(factor, cx, cy) {
			const k = clamp(view.k * factor, 0.05, 6);
			const f = k / view.k;
			view.x = cx - (cx - view.x) * f;
			view.y = cy - (cy - view.y) * f;
			view.k = k;
			autoFit = false;
			drawView();
		}

		function zoomBy(factor) {
			zoomAt(factor, stage.clientWidth / 2, stage.clientHeight / 2);
		}

		let viewAnimation = 0;
		function animateView(target) {
			cancelAnimationFrame(viewAnimation);
			if (reducedMotion()) {
				Object.assign(view, target);
				drawView();
				return;
			}
			const from = { ...view };
			const t0 = performance.now();
			const step = (now) => {
				const t = Math.min(1, (now - t0) / 380);
				const e = 1 - Math.pow(1 - t, 3);
				view.x = from.x + (target.x - from.x) * e;
				view.y = from.y + (target.y - from.y) * e;
				view.k = from.k + (target.k - from.k) * e;
				drawView();
				if (t < 1) viewAnimation = requestAnimationFrame(step);
			};
			viewAnimation = requestAnimationFrame(step);
		}

		function fitNodes(list, animate, ease = 1) {
			const w = stage.clientWidth;
			const ht = stage.clientHeight;
			if (!w || !ht || !list.length) return;
			let x0 = Infinity;
			let y0 = Infinity;
			let x1 = -Infinity;
			let y1 = -Infinity;
			for (const n of list) {
				x0 = Math.min(x0, n.x - n.r);
				x1 = Math.max(x1, n.x + n.r);
				y0 = Math.min(y0, n.y - n.r);
				y1 = Math.max(y1, n.y + n.r + 16);
			}
			const pad = 36;
			const k = clamp(Math.min((w - pad * 2) / Math.max(1, x1 - x0), (ht - pad * 2) / Math.max(1, y1 - y0)), 0.08, 2.2);
			const target = { k, x: w / 2 - ((x0 + x1) / 2) * k, y: ht / 2 - ((y0 + y1) / 2) * k };
			if (animate) {
				animateView(target);
				return;
			}
			view.k += (target.k - view.k) * ease;
			view.x += (target.x - view.x) * ease;
			view.y += (target.y - view.y) * ease;
			drawView();
		}

		function centreOn(n) {
			autoFit = false;
			const k = Math.max(view.k, 1.15);
			animateView({ k, x: stage.clientWidth / 2 - n.x * k, y: stage.clientHeight / 2 - n.y * k });
		}

		// --- controls -------------------------------------------------------------
		function setMode(mode) {
			if (state.mode === mode) return;
			state.mode = mode;
			modeButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(['groups', 'people'][i] === mode)));
			focusCommunity = null;
			autoFit = true;
			if (built) {
				rebuild();
				restart(0.8);
			}
		}

		function setOption(name, value) {
			state[name] = value;
			if (built) {
				rebuild();
				restart(0.6);
			}
		}

		const searchOptions = new Map();
		function fillSearch() {
			const options = [];
			people.forEach((p, i) => {
				const label = p.email ? `${p.name} (${p.email})` : p.name;
				searchOptions.set(label.toLowerCase(), `p${i}`);
				options.push(h('option', { value: label }));
			});
			groups.forEach((g, i) => {
				const label = `${g.name} (group)`;
				searchOptions.set(label.toLowerCase(), `g${i}`);
				options.push(h('option', { value: label }));
			});
			datalist.replaceChildren(...options);
		}

		function runSearch() {
			start();
			const q = searchInput.value.trim().toLowerCase();
			if (!q) {
				searchInput.removeAttribute('aria-invalid');
				clearFocus();
				return;
			}
			let key = searchOptions.get(q);
			if (!key) {
				const pi = people.findIndex((p) => p.name.toLowerCase().includes(q) || p.email.toLowerCase().includes(q));
				if (pi >= 0) key = `p${pi}`;
				else {
					const gi = groups.findIndex((g) => g.name.toLowerCase().includes(q));
					if (gi >= 0) key = `g${gi}`;
				}
			}
			if (!key) {
				searchInput.setAttribute('aria-invalid', 'true');
				return;
			}
			searchInput.removeAttribute('aria-invalid');
			focusOn(key);
		}
		searchInput.addEventListener('change', runSearch);
		searchInput.addEventListener('keydown', (e) => {
			if (e.key === 'Enter') runSearch();
		});
		// Picking a suggestion from the list jumps straight to it.
		searchInput.addEventListener('input', () => {
			if (searchOptions.has(searchInput.value.trim().toLowerCase())) runSearch();
		});

		function focusOn(key) {
			start();
			if (!nodeByKey.has(key) && key.startsWith('g') && state.mode !== 'groups') setMode('groups');
			if (!nodeByKey.has(key) && key.startsWith('p')) {
				state.loners = true;
				lonersBox.checked = true;
				rebuild();
				restart(0.5);
			}
			const n = nodeByKey.get(key);
			if (!n) return;
			focusKey = key;
			focusCommunity = null;
			applyFocus();
			centreOn(n);
		}

		// --- pointer input: hover, pin, drag, pan, pinch, wheel -------------------
		const pointers = new Map();
		let drag = null;
		const local = (e) => {
			const r = svgEl.getBoundingClientRect();
			return { x: e.clientX - r.left, y: e.clientY - r.top };
		};
		const toWorld = (pt) => ({ x: (pt.x - view.x) / view.k, y: (pt.y - view.y) / view.k });
		const nodeAt = (target) => {
			const el = target instanceof Element ? target.closest('.g-node') : null;
			return el ? nodeByKey.get(el.getAttribute('data-key')) : null;
		};

		svgEl.addEventListener('pointerdown', (e) => {
			if (e.pointerType === 'mouse' && e.button !== 0) return;
			start();
			activated = true;
			const pt = local(e);
			pointers.set(e.pointerId, pt);
			svgEl.setPointerCapture(e.pointerId);
			if (pointers.size === 2) {
				if (drag?.node) {
					drag.node.fx = null;
					drag.node.fy = null;
					sim.alphaTarget = 0;
				}
				const [a, b] = [...pointers.values()];
				drag = { kind: 'pinch', dist: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
				return;
			}
			const node = nodeAt(e.target);
			drag = node ? { kind: 'node', node, start: pt, moved: false } : { kind: 'pan', start: pt, origin: { x: view.x, y: view.y }, moved: false };
		});

		svgEl.addEventListener('pointermove', (e) => {
			if (!drag && hoverKey) moveTip(e.clientX, e.clientY);
			if (!pointers.has(e.pointerId) || !drag) return;
			const pt = local(e);
			pointers.set(e.pointerId, pt);
			if (drag.kind === 'pinch') {
				if (pointers.size < 2) return;
				const [a, b] = [...pointers.values()];
				const dist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
				zoomAt(dist / drag.dist, (a.x + b.x) / 2, (a.y + b.y) / 2);
				drag.dist = dist;
				return;
			}
			const dx = pt.x - drag.start.x;
			const dy = pt.y - drag.start.y;
			if (!drag.moved && Math.hypot(dx, dy) < 4) return;
			if (!drag.moved) {
				drag.moved = true;
				hideTip();
				if (drag.kind === 'pan') stage.classList.add('panning');
			}
			if (drag.kind === 'pan') {
				view.x = drag.origin.x + dx;
				view.y = drag.origin.y + dy;
				autoFit = false;
				drawView();
			} else {
				const w = toWorld(pt);
				drag.node.fx = w.x;
				drag.node.fy = w.y;
				autoFit = false;
				sim.alphaTarget = 0.25;
				restart(0.25);
			}
		});

		const endPointer = (e) => {
			pointers.delete(e.pointerId);
			if (!drag) return;
			if (drag.kind === 'pinch') {
				if (pointers.size < 2) drag = null;
				return;
			}
			if (drag.kind === 'node') {
				if (!drag.moved) togglePin(drag.node.key);
				drag.node.fx = null;
				drag.node.fy = null;
				sim.alphaTarget = 0;
				restart(0);
			} else if (!drag.moved && e.type === 'pointerup') {
				clearFocus();
			}
			stage.classList.remove('panning');
			drag = null;
		};
		svgEl.addEventListener('pointerup', endPointer);
		svgEl.addEventListener('pointercancel', endPointer);

		svgEl.addEventListener('pointerover', (e) => {
			if (drag) return;
			const n = nodeAt(e.target);
			if (!n) return;
			if (hoverKey !== n.key) {
				hoverKey = n.key;
				applyFocus();
			}
			showTip(nodeTip(n), e.clientX, e.clientY);
		});
		svgEl.addEventListener('pointerout', (e) => {
			const n = nodeAt(e.target);
			if (!n || (e.relatedTarget instanceof Node && n.el.contains(e.relatedTarget))) return;
			hoverKey = null;
			applyFocus();
			hideTip();
		});

		let hintTimer = 0;
		stage.addEventListener(
			'wheel',
			(e) => {
				if (!(e.ctrlKey || e.metaKey || activated)) {
					hint.textContent = 'Hold Ctrl (⌘ on a Mac) while scrolling to zoom';
					clearTimeout(hintTimer);
					hintTimer = setTimeout(updateNotes, 1600);
					return;
				}
				e.preventDefault();
				start();
				const r = stage.getBoundingClientRect();
				const scale = e.deltaMode === 1 ? 0.05 : e.deltaMode === 2 ? 1 : 0.0022;
				zoomAt(Math.exp(-e.deltaY * scale), e.clientX - r.left, e.clientY - r.top);
			},
			{ passive: false },
		);
		stage.addEventListener('pointerleave', () => {
			activated = false;
		});

		new ResizeObserver(() => {
			if (built && autoFit) fitNodes(nodes, false);
		}).observe(stage);

		// Start when the graph first scrolls into view, not on page load.
		const io = new IntersectionObserver((entries) => {
			if (entries.some((entry) => entry.isIntersecting)) {
				io.disconnect();
				start();
			}
		});
		io.observe(stage);

		// --- table view (the same data as text) --------------------------------
		tableView.addEventListener('toggle', () => {
			if (!tableView.open || tableView.dataset.built) return;
			tableView.dataset.built = '1';
			const rows = groups.map((g, gi) => ({
				id: g.id,
				name: g.name,
				initials: g.initials,
				owners: g.owners,
				members: g.members,
				pending: g.pending,
				memberNames: membersOf[gi].map((p) => ({ name: people[p].name, owner: owners.has(`${p}:${gi}`) })).sort((a, b) => b.owner - a.owner || a.name.localeCompare(b.name)),
			}));
			const memberChips = (list) => {
				const shown = list.slice(0, 12);
				const more = list.length - shown.length;
				return h('div', { class: 'chips' }, shown.map((m) => h('span', { class: m.owner ? 'chip chip-sm chip-primary' : 'chip chip-sm', title: m.owner ? 'Owner' : null }, m.owner ? icon('crown') : null, m.name)), more > 0 ? h('span', { class: 'chip chip-sm chip-outline', text: `+${num(more)} more` }) : null);
			};
			tableView.append(
				h(
					'div',
					{ style: { marginTop: '0.75rem' } },
					dataTable({
						columns: [
							{ key: 'name', label: 'Group', render: (r) => groupCell(r.name, r.initials, r.owners.length ? `${plural(r.owners.length, 'Owner', 'Owners')}: ${r.owners.join(', ')}` : 'No owner'), search: (r) => `${r.name} ${r.memberNames.map((m) => m.name).join(' ')}` },
							{ key: 'memberNames', label: 'Members', sortValue: (r) => r.members, render: (r) => (r.memberNames.length ? memberChips(r.memberNames) : h('span', { class: 'muted', text: 'Nobody yet' })) },
							{ key: 'members', label: 'Count', align: 'right' },
							{ key: 'pending', label: 'Pending', align: 'right' },
						],
						rows,
						sort: { key: 'members', dir: 'desc' },
						noun: ['group', 'groups'],
						empty: 'There are no groups yet.',
						onRow: (r) => focusOn(groupKey.get(r.id)),
					}),
				),
			);
		});

		drawLegend();

		return {
			focus(kind, id) {
				start();
				if (kind === 'community') {
					focusKey = null;
					focusCommunity = id;
					applyFocus();
					const members = nodes.filter((n) => n.kind === 'person' && people[n.i].community === id);
					autoFit = false;
					fitNodes(members.length ? members : nodes, true);
					return;
				}
				const key = kind === 'group' ? groupKey.get(id) : personKey.get(id);
				if (key) focusOn(key);
			},
		};
	}

	window.GiftGraph = { create };
})();
