#!/usr/bin/env node
// Publishes the built web app (build/) as an over-the-air update for the iOS/Android apps.
//
//   npm run ota:publish                      build, zip, upload, make it current
//   npm run ota:publish -- --min-native 1.2.0  only apps at native version 1.2.0+ are offered it
//   npm run ota:publish -- --pause           stop offering updates (apps keep what they have)
//   node scripts/publish-ota.mjs --dry-run   zip build/ and print where, without uploading anything
//
// Works on Windows, macOS and Linux: the zip is written here with Node's own zlib, so no `zip`
// program is needed (Windows has none). Needs Node 22.2 or newer (zlib.crc32).
//
// Needs SUPABASE_URL (the public API address, e.g. https://api.giftamizer.com) and
// SUPABASE_SERVICE_ROLE_KEY in the environment. The key never goes in the repo.
// Backend side: Giftamizer-Supabase volumes/functions/app-update + the app-bundles bucket (0024).
//
// Build with the same REACT_APP_* values as the store build: an update that points at a different
// server would break every app that installs it.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';

const BUCKET = 'app-bundles';
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i >= 0 ? args[i + 1] : fallback;
};

const dryRun = flag('dry-run');
const base = (process.env.SUPABASE_URL ?? '').replace(/\/$/, '');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
if (!dryRun && (!base || !key)) {
	console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY first.');
	process.exit(1);
}

const upload = async (name, body, contentType) => {
	const response = await fetch(`${base}/storage/v1/object/${BUCKET}/${name}`, {
		method: 'POST',
		headers: { Authorization: `Bearer ${key}`, 'Content-Type': contentType, 'x-upsert': 'true' },
		body,
	});
	if (!response.ok) throw new Error(`Uploading ${name} failed: ${response.status} ${await response.text()}`);
};

const publishManifest = (manifest) => upload('manifest.json', JSON.stringify(manifest, null, 2), 'application/json');

if (flag('pause')) {
	await publishManifest({ disabled: true });
	console.log('Updates paused: apps keep the build they have.');
	process.exit(0);
}

const buildDir = resolve('build');
if (!existsSync(join(buildDir, 'index.html'))) {
	console.error('build/index.html not found. Run `npm run build` first (or use `npm run ota:publish`).');
	process.exit(1);
}

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
let sha = 'nogit';
// when the code was committed (unix seconds): app-update never offers this build to a store build whose own
// web code is newer (capacitor.config.ts sends that time as defaultChannel "builtin-<seconds>")
let commitTime;
try {
	sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
	commitTime = Number(execFileSync('git', ['log', '-1', '--format=%ct'], { encoding: 'utf8' }).trim()) || undefined;
} catch {}
const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 12);
const version = `${pkg.version}-ota.${stamp}.${sha}`;

// index.html must sit at the top of the zip, so zip the contents of build/, not the folder.
const zip = zipDirectory(buildDir);
const checksum = createHash('sha256').update(zip).digest('hex');

if (dryRun) {
	const zipPath = join(mkdtempSync(join(tmpdir(), 'giftamizer-ota-')), `${version}.zip`);
	writeFileSync(zipPath, zip);
	console.log(`Dry run: ${version} (${(zip.length / 1024 / 1024).toFixed(1)} MB, sha256 ${checksum}) written to ${zipPath}. Nothing uploaded.`);
	process.exit(0);
}

console.log(`Uploading ${version} (${(zip.length / 1024 / 1024).toFixed(1)} MB)...`);
await upload(`${version}.zip`, zip, 'application/zip');
// The manifest goes last: apps only see a build once its zip is fully uploaded.
await publishManifest({ version, path: `${version}.zip`, checksum, min_native: option('min-native', '0'), commit_time: commitTime });

console.log(`Published ${version}. Apps pick it up the next time they come to the foreground.`);

/**
 * A standard zip of everything under `dir` (paths relative to it, `/` separators, a directory entry
 * for each folder, files deflated), the same layout `zip -qr out.zip .` made run inside `dir`. The
 * updater on both platforms unpacks it. No zip64: fine while the build stays far below 4 GB and
 * 65,535 entries.
 */
function zipDirectory(dir) {
	const entries = [];
	const walk = (folder) => {
		for (const name of readdirSync(folder).sort()) {
			const full = join(folder, name);
			const stats = statSync(full);
			const path = relative(dir, full).split(sep).join('/');
			if (stats.isDirectory()) {
				entries.push({ path: `${path}/`, mtime: stats.mtime, data: Buffer.alloc(0), directory: true });
				walk(full);
			} else {
				entries.push({ path, mtime: stats.mtime, data: readFileSync(full), directory: false });
			}
		}
	};
	walk(dir);

	// MS-DOS date and time, as zip stores them (local time, 2-second steps, years from 1980)
	const dosTime = (d) => (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
	const dosDate = (d) => ((Math.max(d.getFullYear(), 1980) - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();

	const parts = [];
	const central = [];
	let offset = 0;
	for (const entry of entries) {
		const name = Buffer.from(entry.path, 'utf8');
		const compressed = entry.directory ? entry.data : deflateRawSync(entry.data, { level: 9 });
		const method = entry.directory ? 0 : 8; // stored / deflated
		const crc = crc32(entry.data);
		const fields = (header) => {
			header.writeUInt16LE(0x0800, 0); // flags: UTF-8 names
			header.writeUInt16LE(method, 2);
			header.writeUInt16LE(dosTime(entry.mtime), 4);
			header.writeUInt16LE(dosDate(entry.mtime), 6);
			header.writeUInt32LE(crc, 8);
			header.writeUInt32LE(compressed.length, 12);
			header.writeUInt32LE(entry.data.length, 16);
			header.writeUInt16LE(name.length, 20);
			header.writeUInt16LE(0, 22); // extra field length
			return header;
		};

		const local = Buffer.alloc(30);
		local.writeUInt32LE(0x04034b50, 0);
		local.writeUInt16LE(20, 4); // version needed: 2.0
		fields(local.subarray(6)); // a view: writes land in `local`
		parts.push(local, name, compressed);

		const record = Buffer.alloc(46);
		record.writeUInt32LE(0x02014b50, 0);
		record.writeUInt16LE(20, 4); // version made by: 2.0, MS-DOS attributes
		record.writeUInt16LE(20, 6); // version needed
		fields(record.subarray(8));
		record.writeUInt16LE(0, 32); // comment length
		record.writeUInt16LE(0, 34); // disk number
		record.writeUInt16LE(0, 36); // internal attributes
		record.writeUInt32LE(entry.directory ? 0x10 : 0, 38); // external attributes: directory flag
		record.writeUInt32LE(offset, 42);
		central.push(record, name);

		offset += local.length + name.length + compressed.length;
	}

	const centralSize = central.reduce((sum, b) => sum + b.length, 0);
	const end = Buffer.alloc(22);
	end.writeUInt32LE(0x06054b50, 0);
	end.writeUInt16LE(entries.length, 8);
	end.writeUInt16LE(entries.length, 10);
	end.writeUInt32LE(centralSize, 12);
	end.writeUInt32LE(offset, 16);

	return Buffer.concat([...parts, ...central, end]);
}
