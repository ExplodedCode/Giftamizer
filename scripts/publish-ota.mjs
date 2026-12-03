#!/usr/bin/env node
// Publishes the built web app (build/) as an over-the-air update for the iOS/Android apps.
//
//   npm run ota:publish                      build, zip, upload, make it current
//   npm run ota:publish -- --min-native 1.2.0  only apps at native version 1.2.0+ are offered it
//   npm run ota:publish -- --pause           stop offering updates (apps keep what they have)
//
// Needs SUPABASE_URL (the public API address, e.g. https://api.giftamizer.com) and
// SUPABASE_SERVICE_ROLE_KEY in the environment. The key never goes in the repo.
// Backend side: Giftamizer-Supabase volumes/functions/app-update + the app-bundles bucket (0024).
//
// Build with the same REACT_APP_* values as the store build: an update that points at a different
// server would break every app that installs it.

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const BUCKET = 'app-bundles';
const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const option = (name, fallback) => {
	const i = args.indexOf(`--${name}`);
	return i >= 0 ? args[i + 1] : fallback;
};

const base = (process.env.SUPABASE_URL ?? '').replace(/\/$/, '');
const key = process.env.SUPABASE_SERVICE_ROLE_KEY ?? '';
if (!base || !key) {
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
try {
	sha = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
} catch {}
const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 12);
const version = `${pkg.version}-ota.${stamp}.${sha}`;

// index.html must sit at the top of the zip, so zip the contents of build/, not the folder.
const zipPath = join(mkdtempSync(join(tmpdir(), 'giftamizer-ota-')), `${version}.zip`);
execFileSync('zip', ['-qr', zipPath, '.'], { cwd: buildDir });
const zip = readFileSync(zipPath);
const checksum = createHash('sha256').update(zip).digest('hex');

console.log(`Uploading ${version} (${(zip.length / 1024 / 1024).toFixed(1)} MB)...`);
await upload(`${version}.zip`, zip, 'application/zip');
// The manifest goes last: apps only see a build once its zip is fully uploaded.
await publishManifest({ version, path: `${version}.zip`, checksum, min_native: option('min-native', '0') });

console.log(`Published ${version}. Apps pick it up the next time they come to the foreground.`);
