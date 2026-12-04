// Runs after `cap sync` / `cap update` (package.json capacitor:*:after hooks).
//
// On Windows the Capacitor CLI writes the paths of symlinked Swift packages with backslashes
// (`path: "symlinks\CapacitorFirebaseMessaging"`): it builds them with path.join and, unlike other
// package paths, never converts them to forward slashes. Swift Package Manager on macOS can't read
// that, so it would break the iOS build. Put the forward slashes back.
import fs from 'node:fs';
import path from 'node:path';

const file = path.resolve(process.env.CAPACITOR_ROOT_DIR ?? '.', 'ios/App/CapApp-SPM/Package.swift');
if (!fs.existsSync(file)) process.exit(0);

const before = fs.readFileSync(file, 'utf8');
const after = before.replace(/(path: ")(symlinks\\[^"]+)(")/g, (_, open, p, close) => open + p.replaceAll('\\', '/') + close);
if (after !== before) {
	fs.writeFileSync(file, after);
	console.log('fix-spm-paths: forward slashes in', path.relative(process.cwd(), file));
}
