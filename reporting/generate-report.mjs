#!/usr/bin/env node
// Giftamizer database report.
//
// Prompts for the Supabase URL and service role key, reads the whole
// database (read-only), and writes one self-contained HTML report to
// reporting/output/. See reporting/README.md.
//
//   node reporting/generate-report.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { activityWindowStart, buildReport } from './lib/analytics.mjs';
import { ask, askHidden, closePrompts } from './lib/prompt.mjs';
import { renderReport } from './lib/render.mjs';
import { HttpError, ReportError, checkServiceKey, createClient, normalizeUrl } from './lib/supabase.mjs';

/** How far back "new" users, items and groups go. */
const NEW_WINDOW_DAYS = 30;

/** Offered at the URL prompt: the frontend's own fallback (src/lib/useSupabase/api.tsx). */
const DEFAULT_URL = 'https://gift-api.trowbridge.tech';

const OUTPUT_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), 'output');

const useColor = process.stdout.isTTY && !process.env.NO_COLOR;
const paint = (code) => (text) => (useColor ? `\x1b[${code}m${text}\x1b[0m` : String(text));
const bold = paint('1');
const dim = paint('2');
const green = paint('32');
const yellow = paint('33');
const red = paint('31');

/**
 * What is read, with the smallest column lists the report needs. Notably
 * absent: Secret Santa drawings (only the status/name/date JSON fields are
 * selected), the claimer on items_status, item descriptions, and the email
 * addresses on external_invites. `fallback` drops columns added by later
 * migrations, for an older database; `optional` tables only cause a warning.
 */
function tableSpecs(now) {
	const santa = 'secret_santa_status:secret_santa->>status,secret_santa_name:secret_santa->>name,secret_santa_date:secret_santa->>date';
	return [
		{
			key: 'profiles',
			table: 'profiles',
			select: 'user_id,email,first_name,last_name,created_at,avatar_token,bio,enable_lists,enable_archive,enable_trash,enable_snowfall,enable_feed,email_promotional,email_invites',
			fallback: 'user_id,email,first_name,last_name,created_at,avatar_token,bio,enable_lists,enable_archive,enable_trash,enable_snowfall,email_promotional,email_invites',
			order: 'user_id.asc',
		},
		{ key: 'groups', table: 'groups', select: `id,name,created_at,created_by,invite_link,${santa}`, fallback: `id,name,created_at,invite_link,${santa}`, order: 'id.asc' },
		{ key: 'groupMembers', table: 'group_members', select: 'group_id,user_id,owner,invite,created_at', order: 'group_id.asc,user_id.asc' },
		{ key: 'lists', table: 'lists', select: 'id,user_id,name,child_list,created_at', order: 'user_id.asc,id.asc' },
		{ key: 'items', table: 'items', select: 'id,user_id,name,archived,deleted,shopping_item,domains,links,created_at', order: 'id.asc' },
		{ key: 'itemsLists', table: 'items_lists', select: 'item_id,list_id,user_id', order: 'item_id.asc,list_id.asc,user_id.asc' },
		{ key: 'listsGroups', table: 'lists_groups', select: 'list_id,group_id,user_id', order: 'list_id.asc,group_id.asc,user_id.asc' },
		{ key: 'itemsStatus', table: 'items_status', select: 'item_id,status', order: 'item_id.asc' },
		{ key: 'itemImages', table: 'item_images', select: 'item_id', order: 'id.asc', optional: true },
		{ key: 'externalInvites', table: 'external_invites', select: 'group_id,created_at', order: 'group_id.asc,email.asc', optional: true },
		{
			key: 'activity',
			table: 'activity',
			select: 'type,actor_id,created_at',
			order: 'created_at.asc,id.asc',
			filters: { created_at: `gte.${new Date(activityWindowStart(now)).toISOString()}` },
			optional: true,
		},
	];
}

async function readTable(client, spec, warnings) {
	try {
		return await client.selectAll(spec.table, spec);
	} catch (err) {
		// PostgREST answers 400 for a column that doesn't exist yet.
		if (spec.fallback && err instanceof HttpError && err.status === 400) {
			warnings.push(`${spec.table}: read without the newest columns (${err.message}).`);
			return client.selectAll(spec.table, { ...spec, select: spec.fallback });
		}
		throw err;
	}
}

function fileStamp(date) {
	const pad = (n) => String(n).padStart(2, '0');
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}`;
}

async function main() {
	console.log(`\n${bold('Giftamizer database report')}`);
	console.log(dim('Reads the whole database with the service role key and writes an HTML report. Nothing is changed.\n'));

	const url = normalizeUrl(await ask('SUPABASE_URL', DEFAULT_URL));
	const key = await askHidden('SUPABASE_SERVICE_KEY: ');
	closePrompts();
	checkServiceKey(key);

	const client = createClient(url, key);
	console.log(`\nReading ${bold(client.host)}…`);
	await client.checkConnection();

	const now = Date.now();
	const specs = tableSpecs(now);
	const warnings = [];
	const raw = {};
	const width = Math.max('auth users'.length, ...specs.map((spec) => spec.table.length));
	const report = (mark, name, text) => console.log(`  ${mark} ${name.padEnd(width)}  ${text}`);

	await Promise.all([
		...specs.map(async (spec) => {
			try {
				raw[spec.key] = await readTable(client, spec, warnings);
				report(green('✔'), spec.table, `${raw[spec.key].length.toLocaleString()} rows`);
			} catch (err) {
				if (!spec.optional) throw new ReportError(`Could not read ${spec.table}: ${err.message}`);
				raw[spec.key] = null;
				warnings.push(`${spec.table} could not be read (${err.message}); the parts of the report that use it are marked.`);
				report(yellow('!'), spec.table, yellow(`skipped - ${err.message}`));
			}
		}),
		(async () => {
			try {
				raw.authUsers = await client.listAuthUsers();
				report(green('✔'), 'auth users', `${raw.authUsers.length.toLocaleString()} users`);
			} catch (err) {
				raw.authUsers = null;
				warnings.push(`Supabase Auth users could not be read (${err.message}), so sign-in times, sign-up methods and email confirmation are missing.`);
				report(yellow('!'), 'auth users', yellow(`skipped - ${err.message}`));
			}
		})(),
	]);

	const model = buildReport(raw, { now, windowDays: NEW_WINDOW_DAYS, source: client.host, warnings });
	const { html, fontEmbedded } = renderReport(model);

	fs.mkdirSync(OUTPUT_DIR, { recursive: true });
	const file = path.join(OUTPUT_DIR, `giftamizer-report-${fileStamp(new Date(now))}.html`);
	fs.writeFileSync(file, html);

	const t = model.totals;
	console.log(
		`\n${t.users.total.toLocaleString()} users · ${t.items.total.toLocaleString()} items · ${t.lists.total.toLocaleString()} lists · ` +
			`${t.separateLists.total.toLocaleString()} separate lists · ${t.groups.total.toLocaleString()} groups`,
	);
	console.log(`\n${green('Report written')} ${dim(`(${(Buffer.byteLength(html) / 1048576).toFixed(1)} MB)`)}\n  ${file}\n  ${dim(pathToFileURL(file).href)}`);
	if (!fontEmbedded) console.log(dim('  The Inter font was not found in node_modules (run npm install), so the report uses system fonts.'));
	if (warnings.length) console.log(yellow(`\n${warnings.length} warning(s), also listed at the top of the report:`), `\n  - ${warnings.join('\n  - ')}`);
	console.log(yellow('\nThe report contains names and email addresses. Keep it private and do not commit it.\n'));
}

main().catch((err) => {
	if (err instanceof ReportError) console.error(`\n${red('✖')} ${err.message}\n`);
	else console.error(`\n${red('✖ Unexpected error:')}`, err);
	process.exit(1);
});
