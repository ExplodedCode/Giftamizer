// Builds the single, self-contained report file: inlines the stylesheet, the
// two browser scripts, the site's Inter font and logo, and the report data.
//
// The page carries a Content-Security-Policy that blocks every network
// request, so a report full of names and emails can never call out.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE_DIR = path.resolve(here, '..', 'template');
const REPO_ROOT = path.resolve(here, '..', '..');
const FONT_FILE = path.join(REPO_ROOT, 'node_modules', '@fontsource-variable', 'inter', 'files', 'inter-latin-wght-normal.woff2');
const FAVICON_FILE = path.join(REPO_ROOT, 'public', 'favicon.svg');

// Same as the latin subset in @fontsource-variable/inter/index.css.
const LATIN_RANGE = 'U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD';

const CSP = ["default-src 'none'", 'img-src data:', 'font-src data:', "style-src 'unsafe-inline'", "script-src 'unsafe-inline'", "base-uri 'none'", "form-action 'none'"].join('; ');

// Applies the saved Light / Dark / System choice before first paint, so a
// dark-mode reader never sees a white flash (report.js takes over after).
const THEME_BOOT =
	"var t;try{t=localStorage.getItem('giftamizer-report-theme')}catch(e){}" +
	"if(t!=='light'&&t!=='dark')t=matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light';" +
	"if(t==='dark')document.documentElement.classList.add('dark');";

const readTemplate = (file) => fs.readFileSync(path.join(TEMPLATE_DIR, file), 'utf8');

const escapeHtml = (text) => String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// "<" and the two Unicode line separators (U+2028, U+2029) are rewritten as
// JSON \uXXXX escapes, which JSON.parse turns back into the same characters.
// Built from char codes so this file contains no escape sequences or raw
// separators of its own.
const BACKSLASH = String.fromCharCode(92);
const UNSAFE_IN_SCRIPT = new RegExp(`[<${String.fromCharCode(0x2028)}${String.fromCharCode(0x2029)}]`, 'g');

/** JSON that can sit inside a <script> element: no "</script>" or "<!--" in a name can end it. */
export function scriptSafeJson(value) {
	return JSON.stringify(value).replace(UNSAFE_IN_SCRIPT, (c) => `${BACKSLASH}u${c.charCodeAt(0).toString(16).padStart(4, '0')}`);
}

function fontFace() {
	if (!fs.existsSync(FONT_FILE)) return null;
	const base64 = fs.readFileSync(FONT_FILE).toString('base64');
	return `@font-face{font-family:'Inter Variable';font-style:normal;font-display:swap;font-weight:100 900;src:url(data:font/woff2;base64,${base64}) format('woff2-variations');unicode-range:${LATIN_RANGE};}`;
}

function faviconHref() {
	if (!fs.existsSync(FAVICON_FILE)) return null;
	return `data:image/svg+xml;base64,${fs.readFileSync(FAVICON_FILE).toString('base64')}`;
}

/** @returns {{ html: string, fontEmbedded: boolean }} */
export function renderReport(model) {
	const font = fontFace();
	const favicon = faviconHref();
	const title = `Giftamizer database report · ${model.meta.generatedAt.slice(0, 10)}`;

	const lines = [
		'<!doctype html>',
		'<html lang="en">',
		'<head>',
		'<meta charset="utf-8">',
		'<meta name="viewport" content="width=device-width, initial-scale=1">',
		`<meta http-equiv="Content-Security-Policy" content="${CSP}">`,
		'<meta name="robots" content="noindex, nofollow">',
		`<title>${escapeHtml(title)}</title>`,
		favicon ? `<link rel="icon" type="image/svg+xml" href="${favicon}">` : '',
		`<script>${THEME_BOOT}</script>`,
		'<style>',
		font ?? '',
		readTemplate('report.css'),
		'</style>',
		'</head>',
		'<body>',
		'<div id="app"><noscript><p style="padding:2rem;font-family:system-ui,sans-serif">This report needs JavaScript to draw its tables and charts.</p></noscript></div>',
		`<script type="application/json" id="report-data">${scriptSafeJson(model)}</script>`,
		'<script>',
		readTemplate('graph.js'),
		'</script>',
		'<script>',
		readTemplate('report.js'),
		'</script>',
		'</body>',
		'</html>',
		'',
	];
	return { html: lines.join('\n'), fontEmbedded: Boolean(font) };
}
