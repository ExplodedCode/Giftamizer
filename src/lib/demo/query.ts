// Parsing and evaluating the PostgREST query grammar that supabase-js writes into request URLs:
// select=*,lists:items_lists!inner(list_id),...  user_id=eq.<id>  or=(a.is.null,a.eq.)  order=name.asc
import type { Row } from './db';

//#region select

export type SelectNode =
	| { kind: 'star' }
	| { kind: 'column'; name: string; alias?: string }
	| { kind: 'embed'; table: string; alias?: string; hint?: string; inner: boolean; children: SelectNode[] };

export const embedKey = (node: { table: string; alias?: string }) => node.alias ?? node.table;

/** Parses a `select` parameter. A stray `)` at the top level is skipped, as PostgREST does. */
export function parseSelect(input: string | null | undefined): SelectNode[] {
	const text = (input ?? '*').replace(/\s+/g, '');
	let i = 0;

	const parseList = (depth: number): SelectNode[] => {
		const nodes: SelectNode[] = [];
		let token = '';
		const pushColumn = () => {
			if (token) nodes.push(parseColumn(token));
			token = '';
		};

		while (i < text.length) {
			const c = text[i++];
			if (c === ',') pushColumn();
			else if (c === '(') {
				const head = token;
				token = '';
				nodes.push({ ...parseEmbedHead(head), children: parseList(depth + 1) });
			} else if (c === ')') {
				if (depth > 0) {
					pushColumn();
					return nodes;
				}
			} else token += c;
		}
		pushColumn();
		return nodes;
	};

	const nodes = parseList(0);
	return nodes.length > 0 ? nodes : [{ kind: 'star' }];
}

function splitAlias(token: string): { alias?: string; rest: string } {
	// alias:name, but not a cast (name::text)
	const match = /^([^:]+):(?!:)(.+)$/.exec(token);
	return match ? { alias: match[1], rest: match[2] } : { rest: token };
}

function parseColumn(token: string): SelectNode {
	if (token === '*') return { kind: 'star' };
	const { alias, rest } = splitAlias(token.replace(/^\.\.\./, ''));
	return { kind: 'column', name: rest.split('::')[0], alias };
}

function parseEmbedHead(token: string): Omit<Extract<SelectNode, { kind: 'embed' }>, 'children'> {
	const { alias, rest } = splitAlias(token.replace(/^\.\.\./, ''));
	const [table, ...modifiers] = rest.split('!');
	const hint = modifiers.find((m) => m !== 'inner' && m !== 'left');
	return { kind: 'embed', table, alias, hint, inner: modifiers.includes('inner') };
}

//#endregion

//#region filters

export type Condition =
	| { kind: 'compare'; column: string; op: string; value: string; not: boolean }
	| { kind: 'logic'; op: 'and' | 'or'; conditions: Condition[]; not: boolean };

/** `column=op.value`, e.g. ('user_id', 'eq.123') or ('shopping_item', 'not.is.null'). */
export function parseFilter(column: string, raw: string): Condition {
	let rest = raw;
	let not = false;
	if (rest.startsWith('not.')) {
		not = true;
		rest = rest.slice(4);
	}
	const dot = rest.indexOf('.');
	return { kind: 'compare', column, op: dot === -1 ? rest : rest.slice(0, dot), value: dot === -1 ? '' : rest.slice(dot + 1), not };
}

/** `or=(a.eq.1,b.is.null)` / `and=(...)`, possibly nested. */
export function parseLogic(op: 'and' | 'or', raw: string, not = false): Condition {
	const inner = raw.replace(/^\(/, '').replace(/\)$/, '');
	const conditions = splitTopLevel(inner).map((part): Condition => {
		let text = part;
		let negate = false;
		if (text.startsWith('not.')) {
			negate = true;
			text = text.slice(4);
		}
		const nested = /^(and|or)(\(.*\))$/.exec(text);
		if (nested) return parseLogic(nested[1] as 'and' | 'or', nested[2], negate);

		const dot = text.indexOf('.');
		const condition = parseFilter(text.slice(0, dot), text.slice(dot + 1)) as Extract<Condition, { kind: 'compare' }>;
		return negate ? { ...condition, not: !condition.not } : condition;
	});
	return { kind: 'logic', op, conditions, not };
}

/** Splits on commas outside parentheses and double quotes. */
export function splitTopLevel(text: string): string[] {
	const parts: string[] = [];
	let depth = 0;
	let quoted = false;
	let current = '';
	for (const c of text) {
		if (c === '"') quoted = !quoted;
		else if (!quoted && c === '(') depth++;
		else if (!quoted && c === ')') depth--;
		if (c === ',' && depth === 0 && !quoted) {
			parts.push(current);
			current = '';
		} else current += c;
	}
	if (current !== '' || parts.length > 0) parts.push(current);
	return parts;
}

const unquote = (value: string) => (value.startsWith('"') && value.endsWith('"') ? value.slice(1, -1).replace(/\\"/g, '"') : value);

/** `(a,b,"c d")` or `{a,b}` → ['a', 'b', 'c d'] */
function parseList(value: string): string[] {
	const inner = value.replace(/^[({]/, '').replace(/[)}]$/, '');
	return inner === '' ? [] : splitTopLevel(inner).map(unquote);
}

function equalsValue(value: unknown, raw: string): boolean {
	if (typeof value === 'boolean') return String(value) === raw;
	if (typeof value === 'number') return raw !== '' && Number(raw) === value;
	if (typeof value === 'object' && value !== null) return JSON.stringify(value) === raw;
	return String(value) === raw;
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}/;

function compareToRaw(value: unknown, raw: string): number {
	if (typeof value === 'number') return value - Number(raw);
	const text = String(value);
	if (ISO_DATE.test(text) && ISO_DATE.test(raw)) {
		const a = Date.parse(text);
		const b = Date.parse(raw);
		if (!Number.isNaN(a) && !Number.isNaN(b)) return a - b;
	}
	return text < raw ? -1 : text > raw ? 1 : 0;
}

function likeToRegExp(pattern: string, caseInsensitive: boolean) {
	const source = pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/[%*]/g, '.*').replace(/_/g, '.');
	return new RegExp(`^${source}$`, caseInsensitive ? 'i' : undefined);
}

const warned = new Set<string>();
export function warnOnce(message: string) {
	if (warned.has(message)) return;
	warned.add(message);
	if (import.meta.env.DEV) console.warn(`[demo] ${message}`);
}

function compare(value: unknown, op: string, raw: string): boolean {
	switch (op) {
		case 'eq':
			return equalsValue(value, raw);
		case 'neq':
			return !equalsValue(value, raw);
		case 'gt':
			return compareToRaw(value, raw) > 0;
		case 'gte':
			return compareToRaw(value, raw) >= 0;
		case 'lt':
			return compareToRaw(value, raw) < 0;
		case 'lte':
			return compareToRaw(value, raw) <= 0;
		case 'like':
			return likeToRegExp(raw, false).test(String(value));
		case 'ilike':
			return likeToRegExp(raw, true).test(String(value));
		case 'in':
			return parseList(raw).some((item) => equalsValue(value, item));
		case 'cs': {
			const wanted = raw.startsWith('[') ? (JSON.parse(raw) as unknown[]).map(String) : parseList(raw);
			return Array.isArray(value) && wanted.every((w) => value.map(String).includes(w));
		}
		case 'ov':
			return Array.isArray(value) && parseList(raw).some((w) => value.map(String).includes(w));
		case 'fts':
		case 'plfts':
		case 'phfts':
		case 'wfts': {
			const words = String(value).toLowerCase();
			return raw
				.replace(/^\([^)]*\)/, '')
				.toLowerCase()
				.split(/[\s&|+:*']+/)
				.filter(Boolean)
				.every((term) => words.includes(term));
		}
		default:
			warnOnce(`filter operator "${op}" is not supported in the demo`);
			return false;
	}
}

function isValue(value: unknown, raw: string): boolean {
	switch (raw) {
		case 'null':
			return value === null || value === undefined;
		case 'true':
			return value === true;
		case 'false':
			return value === false;
		case 'unknown':
			return value === null || value === undefined;
		default:
			return false;
	}
}

/** Evaluates a filter against a row. Like SQL, a comparison with a missing value is never true. */
export function evaluate(row: Row, condition: Condition): boolean {
	if (condition.kind === 'logic') {
		const result = condition.op === 'and' ? condition.conditions.every((c) => evaluate(row, c)) : condition.conditions.some((c) => evaluate(row, c));
		return condition.not ? !result : result;
	}

	const value = row[condition.column];
	if (condition.op === 'is') {
		const result = isValue(value, condition.value);
		return condition.not ? !result : result;
	}
	if (value === null || value === undefined) return false;
	const result = compare(value, condition.op, condition.value);
	return condition.not ? !result : result;
}

//#endregion

//#region order

export interface OrderTerm {
	column: string;
	ascending: boolean;
	nullsFirst: boolean;
}

/** `sort_order.asc,name.desc.nullslast` */
export function parseOrder(raw: string): OrderTerm[] {
	return splitTopLevel(raw).map((term) => {
		const [column, ...modifiers] = term.split('.');
		const ascending = !modifiers.includes('desc');
		const nullsFirst = modifiers.includes('nullsfirst') ? true : modifiers.includes('nullslast') ? false : !ascending; // Postgres default: NULLS LAST for ASC
		return { column, ascending, nullsFirst };
	});
}

function compareValues(a: unknown, b: unknown): number {
	if (typeof a === 'number' && typeof b === 'number') return a - b;
	if (typeof a === 'boolean' && typeof b === 'boolean') return Number(a) - Number(b);
	return String(a).localeCompare(String(b));
}

/** Sorts items by their raw rows (the shaped output may not carry the ordering columns). */
export function sortByOrder<T>(entries: T[], getRow: (entry: T) => Row, terms: OrderTerm[]): T[] {
	if (terms.length === 0) return entries;
	return [...entries].sort((x, y) => {
		const a = getRow(x);
		const b = getRow(y);
		for (const term of terms) {
			const va = a[term.column];
			const vb = b[term.column];
			const aNull = va === null || va === undefined;
			const bNull = vb === null || vb === undefined;
			if (aNull && bNull) continue;
			if (aNull || bNull) return aNull === term.nullsFirst ? -1 : 1;
			const result = compareValues(va, vb);
			if (result !== 0) return term.ascending ? result : -result;
		}
		return 0;
	});
}

//#endregion
