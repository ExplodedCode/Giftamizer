// Starting, leaving and keeping a demo. Each switch reloads the page, so the app starts again
// with the right client, an empty query cache and fresh listeners.
import { randomId } from '../utils';
import type { SupabaseClient } from '@supabase/supabase-js';
import ReactGA from 'react-ga4';

import { DemoDB, DemoRecord } from './db';
import { getDemoSessionId, getPendingImportId, markDemoUsed, setDemoSessionId, setPendingImportId } from './flag';
import { deleteRecord, loadRecord, PENDING_MAX_AGE, purgeStaleRecords, saveRecord } from './idb';
import { createDemoClient } from './client';
import { createSeed } from './seed';

/** Removes demos nobody will come back to. */
export function tidyDemos() {
	return purgeStaleRecords([getDemoSessionId(), getPendingImportId()]);
}

/** Seeds a new demo for this tab and opens it. */
export async function startDemo() {
	markDemoUsed();
	await tidyDemos();
	const id = randomId();
	await saveRecord(createSeed(id));
	setDemoSessionId(id);
	ReactGA.event({ category: 'demo', action: 'Start Demo' });
	window.location.assign('/');
}

/** This tab's demo, ready to use; null (and the flag cleared) when it can't be opened. */
export async function openDemo(): Promise<{ db: DemoDB; client: SupabaseClient } | null> {
	const id = getDemoSessionId();
	if (!id) return null;
	try {
		const record = await loadRecord(id);
		if (record && !record.pendingImport) {
			const db = new DemoDB(record);
			return { db, client: createDemoClient(db) };
		}
	} catch (error) {
		console.error('[demo] could not open the demo', error);
	}
	setDemoSessionId(null);
	return null;
}

/** Leaves the demo and throws away everything in it. */
export async function exitDemo() {
	const id = getDemoSessionId();
	setDemoSessionId(null);
	if (id) await deleteRecord(id).catch(() => undefined);
	ReactGA.event({ category: 'demo', action: 'Exit Demo' });
	window.location.assign('/');
}

/** Sets the demo aside for the account the visitor is about to create, and goes to sign-up. */
export async function convertDemo(db: DemoDB) {
	db.record.pendingImport = { at: Date.now() };
	db.save();
	await db.flush();
	setPendingImportId(db.record.id);
	setDemoSessionId(null);
	ReactGA.event({ category: 'demo', action: 'Create Account' });
	window.location.assign('/signup?demo=1');
}

/** The demo set aside for a new account, if it is still waiting. */
export async function loadPendingImport(): Promise<DemoRecord | null> {
	const id = getPendingImportId();
	if (!id) return null;
	const record = await loadRecord(id).catch(() => undefined);
	if (record?.pendingImport && Date.now() - record.pendingImport.at <= PENDING_MAX_AGE) return record;
	await discardPendingImport();
	return null;
}

/** Forgets the demo that was set aside. */
export async function discardPendingImport() {
	const id = getPendingImportId();
	setPendingImportId(null);
	if (id) await deleteRecord(id).catch(() => undefined);
}

/** From the sign-up page: back into the demo that was set aside, as it was. */
export async function resumeDemo() {
	const record = await loadPendingImport();
	if (!record) {
		window.location.assign('/');
		return;
	}
	delete record.pendingImport;
	record.updatedAt = Date.now();
	await saveRecord(record);
	setPendingImportId(null);
	setDemoSessionId(record.id);
	window.location.assign('/');
}
