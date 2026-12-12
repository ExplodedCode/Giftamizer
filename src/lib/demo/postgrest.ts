// Answers /rest/v1 requests (tables and RPCs) from the demo database, the way PostgREST would:
// embedded resources, filters on them, !inner joins, ordering, single-object responses and
// PostgREST-shaped errors. Row-level security is reduced to the few rules the UI depends on.
import type { Row } from './db';
import { ConflictMode, DemoContext, DemoWriteError, deleteRow, insertRow, updateRow } from './mutations';
import { Condition, embedKey, evaluate, OrderTerm, parseFilter, parseLogic, parseOrder, parseSelect, SelectNode, sortByOrder, warnOnce } from './query';
import { isOneToOne, matchesParent, primaryKey, RELATIONS } from './schema';
import { callRpc } from './rpc';

export interface DemoResponse {
	status: number;
	body?: unknown;
	headers?: Record<string, string>;
}

type EmbedNode = Extract<SelectNode, { kind: 'embed' }>;

interface Plan {
	select: SelectNode[];
	/** Keyed by embed path: '' is the top level, 'items_lists.lists' a nested embed. */
	filters: Map<string, Condition[]>;
	orders: Map<string, OrderTerm[]>;
	limits: Map<string, number>;
	offsets: Map<string, number>;
}

const RESERVED = new Set(['select', 'columns', 'on_conflict']);

function buildPlan(params: URLSearchParams): Plan {
	const plan: Plan = { select: parseSelect(params.get('select')), filters: new Map(), orders: new Map(), limits: new Map(), offsets: new Map() };
	const addFilter = (path: string, condition: Condition) => plan.filters.set(path, [...(plan.filters.get(path) ?? []), condition]);

	params.forEach((value, key) => {
		if (RESERVED.has(key)) return;
		const segments = key.split('.');
		const last = segments[segments.length - 1];
		const path = segments.slice(0, -1).join('.');
		if (last === 'order') plan.orders.set(path, parseOrder(value));
		else if (last === 'limit') plan.limits.set(path, Number(value));
		else if (last === 'offset') plan.offsets.set(path, Number(value));
		else if (last === 'or' || last === 'and') addFilter(path, parseLogic(last, value));
		else addFilter(path, parseFilter(last, value));
	});
	return plan;
}

//#region Visibility (the RLS rules the UI relies on)

function isChildListItem(ctx: DemoContext, item: Row) {
	return ctx.db
		.table('items_lists')
		.filter((il) => il.item_id === item.id)
		.some((il) => ctx.db.table('lists').some((l) => l.id === il.list_id && l.user_id === il.user_id && l.child_list));
}

function isVisible(ctx: DemoContext, table: string, row: Row): boolean {
	const me = ctx.userId;
	switch (table) {
		case 'items':
			// other people's archived and deleted items are hidden from their groups
			return row.user_id === me || (!row.archived && !row.deleted);
		case 'items_status': {
			// no spoilers: nobody sees claims on their own items, except on lists they keep for a child (0012)
			if (row.user_id === me) return true;
			const item = ctx.db.table('items').find((i) => i.id === row.item_id);
			return !item || item.user_id !== me || isChildListItem(ctx, item);
		}
		case 'notifications':
		case 'data_exports':
			return row.user_id === me;
		case 'user_blocks':
			return row.blocker_id === me;
		case 'activity':
		case 'content_reports':
			return false;
		default:
			return true;
	}
}

//#endregion

//#region Embedding

interface Resolved {
	target: string;
	toOne: boolean;
	related: (parent: Row) => Row[];
}

function resolveEmbed(ctx: DemoContext, source: string, node: EmbedNode): Resolved | null {
	const target = node.table;
	const rowsOf = (table: string) => ctx.db.table(table);
	const candidates: (Resolved & { names: string[] })[] = [];

	for (const relation of RELATIONS) {
		// many-to-one: the source row holds the foreign key
		if (relation.from === source && relation.to === target) {
			candidates.push({
				target,
				toOne: true,
				names: [relation.name, relation.fromColumns.join(',')],
				related: (parent) => rowsOf(target).filter((row) => matchesParent(relation, parent, row)),
			});
		}
		// one-to-many (or one-to-one when the key is the child's whole primary key)
		if (relation.from === target && relation.to === source) {
			candidates.push({
				target,
				toOne: isOneToOne(relation),
				names: [relation.name, relation.fromColumns.join(',')],
				related: (parent) => rowsOf(target).filter((row) => matchesParent(relation, row, parent)),
			});
		}
	}

	// many-to-many through a junction table whose primary key holds both foreign keys
	if (candidates.length === 0) {
		for (const toSource of RELATIONS) {
			if (toSource.to !== source || !toSource.fromColumns.every((c) => primaryKey(toSource.from).includes(c))) continue;
			for (const toTarget of RELATIONS) {
				if (toTarget.from !== toSource.from || toTarget.to !== target || !toTarget.fromColumns.every((c) => primaryKey(toTarget.from).includes(c))) continue;
				const junction = toSource.from;
				candidates.push({
					target,
					toOne: false,
					names: [junction],
					related: (parent) => {
						const links = rowsOf(junction).filter((j) => matchesParent(toSource, j, parent));
						return rowsOf(target).filter((row) => links.some((j) => matchesParent(toTarget, j, row)));
					},
				});
			}
		}
	}

	const matching = node.hint ? candidates.filter((c) => c.names.includes(node.hint!)) : candidates;
	if (matching.length === 0) {
		warnOnce(`no relationship between "${source}" and "${target}"${node.hint ? ` (hint ${node.hint})` : ''}`);
		return null;
	}
	if (matching.length > 1) warnOnce(`ambiguous embed "${target}" in "${source}"; using the first relationship`);
	return matching[0];
}

/** Builds the output object for a row, or null when an !inner embed left nothing. */
function shapeRow(ctx: DemoContext, table: string, raw: Row, nodes: SelectNode[], path: string, plan: Plan): Row | null {
	const out: Row = {};
	for (const node of nodes) {
		if (node.kind === 'star') {
			Object.assign(out, raw);
		} else if (node.kind === 'column') {
			out[node.alias ?? node.name] = raw[node.name] ?? null;
		} else {
			const key = embedKey(node);
			const resolved = resolveEmbed(ctx, table, node);
			if (!resolved) {
				out[key] = null;
				continue;
			}

			const childPath = path ? `${path}.${key}` : key;
			const conditions = plan.filters.get(childPath) ?? [];
			const children = resolved
				.related(raw)
				.filter((child) => isVisible(ctx, resolved.target, child) && conditions.every((c) => evaluate(child, c)))
				.map((child) => ({ child, shaped: shapeRow(ctx, resolved.target, child, node.children, childPath, plan) }))
				.filter((entry): entry is { child: Row; shaped: Row } => entry.shaped !== null);

			let ordered = sortByOrder(children, (e) => e.child, plan.orders.get(childPath) ?? []);
			const offset = plan.offsets.get(childPath) ?? 0;
			const limit = plan.limits.get(childPath);
			ordered = ordered.slice(offset, limit !== undefined ? offset + limit : undefined);

			if (resolved.toOne) {
				out[key] = ordered[0]?.shaped ?? null;
				if (node.inner && out[key] === null) return null;
			} else {
				out[key] = ordered.map((e) => e.shaped);
				if (node.inner && ordered.length === 0) return null;
			}
		}
	}
	return out;
}

//#endregion

//#region Responses

const pgError = (status: number, code: string, message: string, details: string | null = null): DemoResponse => ({ status, body: { code, message, details, hint: null } });

function wantsObject(headers: Headers) {
	return (headers.get('Accept') ?? '').includes('application/vnd.pgrst.object+json');
}

function preferences(headers: Headers) {
	const prefer = headers.get('Prefer') ?? '';
	return {
		representation: prefer.includes('return=representation'),
		count: /count=(exact|planned|estimated)/.test(prefer),
		conflict: (prefer.includes('resolution=merge-duplicates') ? 'merge' : prefer.includes('resolution=ignore-duplicates') ? 'ignore' : 'error') as ConflictMode,
	};
}

/** A result as an array, or as one object when `.single()` asked for it. */
function respond(rows: Row[], headers: Headers, status: number, total?: number): DemoResponse {
	const extra: Record<string, string> = {};
	if (total !== undefined) extra['Content-Range'] = `${rows.length ? `0-${rows.length - 1}` : '*'}/${total}`;
	if (wantsObject(headers)) {
		if (rows.length !== 1) return pgError(406, 'PGRST116', 'JSON object requested, multiple (or no) rows returned', `The result contains ${rows.length} rows`);
		return { status, body: rows[0], headers: extra };
	}
	return { status, body: rows, headers: extra };
}

//#endregion

function selectRows(ctx: DemoContext, table: string, plan: Plan): { rows: Row[]; total: number } {
	const conditions = plan.filters.get('') ?? [];
	const matched = ctx.db
		.table(table)
		.filter((row) => isVisible(ctx, table, row) && conditions.every((c) => evaluate(row, c)))
		.map((row) => ({ row, shaped: shapeRow(ctx, table, row, plan.select, '', plan) }))
		.filter((entry): entry is { row: Row; shaped: Row } => entry.shaped !== null);

	const ordered = sortByOrder(matched, (e) => e.row, plan.orders.get('') ?? []);
	const offset = plan.offsets.get('') ?? 0;
	const limit = plan.limits.get('');
	return { rows: ordered.slice(offset, limit !== undefined ? offset + limit : undefined).map((e) => e.shaped), total: matched.length };
}

/** Rows a write is aimed at: the top-level filters, among the rows the user can see. */
function targetRows(ctx: DemoContext, table: string, plan: Plan): Row[] {
	const conditions = plan.filters.get('') ?? [];
	return ctx.db.table(table).filter((row) => isVisible(ctx, table, row) && conditions.every((c) => evaluate(row, c)));
}

function shapeWritten(ctx: DemoContext, table: string, rows: Row[], plan: Plan): Row[] {
	const select = plan.select;
	return rows.map((row) => shapeRow(ctx, table, row, select, '', { ...plan, filters: new Map() }) ?? { ...row });
}

export function handlePostgrest(ctx: DemoContext, method: string, resource: string, params: URLSearchParams, headers: Headers, body: unknown): DemoResponse {
	const plan = buildPlan(params);
	const prefer = preferences(headers);

	try {
		// RPC: the function's rows, then any filters, order and limit chained after .rpc()
		if (resource.startsWith('rpc/')) {
			const result = callRpc(ctx, resource.slice(4), (body ?? {}) as Row);
			ctx.db.save();
			if (!Array.isArray(result)) return { status: 200, body: result ?? null };
			const conditions = plan.filters.get('') ?? [];
			let rows = result.filter((row) => conditions.every((c) => evaluate(row, c)));
			rows = sortByOrder(rows, (r) => r, plan.orders.get('') ?? []);
			const offset = plan.offsets.get('') ?? 0;
			const limit = plan.limits.get('');
			return respond(rows.slice(offset, limit !== undefined ? offset + limit : undefined), headers, 200);
		}

		const table = resource;
		if (!ctx.db.hasTable(table)) warnOnce(`table "${table}" has no demo data`);

		switch (method) {
			case 'GET':
			case 'HEAD': {
				const { rows, total } = selectRows(ctx, table, plan);
				return respond(rows, headers, 200, prefer.count ? total : undefined);
			}
			case 'POST': {
				const inputs = (Array.isArray(body) ? body : [body]) as Row[];
				const onConflict = params.get('on_conflict')?.split(',').map((c) => c.replace(/"/g, '').trim());
				const written = inputs.map((input) => insertRow(ctx, table, { ...input }, prefer.conflict, onConflict)).filter((row): row is Row => row !== null);
				ctx.db.save();
				return prefer.representation ? respond(shapeWritten(ctx, table, written, plan), headers, 201) : { status: 201 };
			}
			case 'PATCH': {
				const patch = (body ?? {}) as Row;
				const updated = targetRows(ctx, table, plan).map((row) => updateRow(ctx, table, row, patch));
				ctx.db.save();
				return prefer.representation ? respond(shapeWritten(ctx, table, updated, plan), headers, 200) : { status: 204 };
			}
			case 'DELETE': {
				const removed = targetRows(ctx, table, plan).map((row) => ({ ...row }));
				targetRows(ctx, table, plan).forEach((row) => deleteRow(ctx, table, row));
				ctx.db.save();
				return prefer.representation ? respond(removed, headers, 200) : { status: 204 };
			}
			default:
				return pgError(405, 'PGRST000', `${method} is not supported`);
		}
	} catch (error) {
		if (error instanceof DemoWriteError) return pgError(error.status, error.code, error.message, error.details);
		console.error('[demo]', error);
		return pgError(500, 'XX000', error instanceof Error ? error.message : String(error));
	}
}
