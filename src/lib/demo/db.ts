import { saveRecord } from './idb';
import { rowKey } from './schema';

export type Row = Record<string, any>;

/** One demo session, as kept in IndexedDB. */
export interface DemoRecord {
	id: string;
	/** The demo account's user id. */
	userId: string;
	createdAt: number;
	updatedAt: number;
	/** Every table, as plain rows. */
	tables: Record<string, Row[]>;
	/** Pictures by `${bucket}/${path}`: an uploaded Blob, or a URL for the sample ones. */
	images: Record<string, Blob | string>;
	/** Per table, the keys (schema.rowKey) of rows that came with the demo. Never imported. */
	seeded: Record<string, string[]>;
	/** The demo account's profile as it started, to tell which settings the visitor changed. */
	seedProfile: Row;
	/** Set when the visitor chose to create an account and keep what they made. */
	pendingImport?: { at: number };
}

const SAVE_DELAY_MS = 300;

/** The demo's in-memory database, saved back to IndexedDB shortly after each change. */
export class DemoDB {
	readonly record: DemoRecord;
	private saveTimer: ReturnType<typeof setTimeout> | undefined;
	private saving: Promise<unknown> = Promise.resolve();
	private seededKeys: Record<string, Set<string>>;

	constructor(record: DemoRecord) {
		this.record = record;
		this.seededKeys = Object.fromEntries(Object.entries(record.seeded).map(([table, keys]) => [table, new Set(keys)]));
	}

	get userId() {
		return this.record.userId;
	}

	/** The rows of a table (created empty when unknown). */
	table(name: string): Row[] {
		return (this.record.tables[name] ??= []);
	}

	hasTable(name: string) {
		return name in this.record.tables;
	}

	isSeeded(table: string, row: Row) {
		return this.seededKeys[table]?.has(rowKey(table, row)) ?? false;
	}

	/** Saves soon; several changes in a row are written once. */
	save() {
		this.record.updatedAt = Date.now();
		if (this.saveTimer) clearTimeout(this.saveTimer);
		this.saveTimer = setTimeout(() => {
			this.saveTimer = undefined;
			this.saving = this.write();
		}, SAVE_DELAY_MS);
	}

	/** Writes any pending change now. */
	async flush() {
		if (this.saveTimer) {
			clearTimeout(this.saveTimer);
			this.saveTimer = undefined;
			this.saving = this.write();
		}
		await this.saving;
	}

	private write() {
		return saveRecord(this.record).catch((error) => console.error('[demo] could not save the demo', error));
	}
}
