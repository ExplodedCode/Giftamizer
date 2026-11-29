// Terminal prompts for the report script: a plain question with an optional
// default, and a masked question for the service key.
//
// When stdin is not a terminal (input piped in), both read plain lines from
// one shared reader, so several prompts can be answered from a single pipe.

import readline from 'node:readline';
import { stdin, stdout } from 'node:process';

// CSI / SS3 escape sequences: arrow keys, Home/End and the bracketed-paste
// markers (ESC[200~ ... ESC[201~) some terminals wrap pasted text in.
const ESCAPE_SEQUENCE = /\x1b(?:\[[0-9;?]*[ -/]*[@-~]|O.)/g;
const MASK_PREVIEW = 16;

let pipedReader = null;
let pipedLines = null;

async function readPipedLine(question) {
	stdout.write(question);
	if (!pipedLines) {
		pipedReader = readline.createInterface({ input: stdin, crlfDelay: Infinity });
		pipedLines = pipedReader[Symbol.asyncIterator]();
	}
	const { value, done } = await pipedLines.next();
	stdout.write('\n');
	return done ? '' : value;
}

/** Releases stdin once all questions are answered, so the process can exit. */
export function closePrompts() {
	pipedReader?.close();
	stdin.pause();
}

function exitOnCtrlC() {
	stdout.write('\n');
	process.exit(130);
}

/**
 * Asks a question and returns the trimmed answer. Pressing Enter on an empty
 * line returns `defaultValue`, which is shown in brackets.
 */
export async function ask(question, defaultValue = '') {
	const prompt = `${question}${defaultValue ? ` [${defaultValue}]` : ''}: `;
	if (!stdin.isTTY) return (await readPipedLine(prompt)).trim() || defaultValue;

	const rl = readline.createInterface({ input: stdin, output: stdout });
	rl.on('SIGINT', exitOnCtrlC);
	try {
		const answer = await new Promise((resolve) => rl.question(prompt, resolve));
		return answer.trim() || defaultValue;
	} finally {
		rl.close();
	}
}

/**
 * Asks for a secret without echoing it. The line shows a short run of `*`
 * instead, so long pasted keys never wrap. Supports paste, Backspace, Ctrl+U
 * (clear), Ctrl+C (quit) and Enter.
 */
export function askHidden(question) {
	if (!stdin.isTTY) return readPipedLine(question).then((v) => v.trim());

	return new Promise((resolve) => {
		let value = '';
		const redraw = () => {
			readline.cursorTo(stdout, 0);
			readline.clearLine(stdout, 0);
			const shown = Math.min(value.length, MASK_PREVIEW);
			stdout.write(question + '*'.repeat(shown) + (value.length > MASK_PREVIEW ? '…' : ''));
		};
		const finish = () => {
			stdin.removeListener('data', onData);
			stdin.setRawMode(false);
			stdin.pause();
			stdout.write('\n');
			resolve(value.trim());
		};
		const onData = (chunk) => {
			const text = String(chunk).replace(ESCAPE_SEQUENCE, '');
			for (const ch of text) {
				if (ch === '\r' || ch === '\n') return finish();
				if (ch === '\u0003') {
					stdin.setRawMode(false);
					exitOnCtrlC();
				}
				if (ch === '\u0004') {
					if (!value) return finish();
					continue;
				}
				if (ch === '\u007f' || ch === '\b') value = value.slice(0, -1);
				else if (ch === '\u0015') value = '';
				else if (ch >= ' ') value += ch;
			}
			redraw();
		};

		stdout.write(question);
		stdin.setRawMode(true);
		stdin.setEncoding('utf8');
		stdin.resume();
		stdin.on('data', onData);
	});
}
