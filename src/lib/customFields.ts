import { CustomField } from './useSupabase/types';

/** A row with only one of name/value filled in — it must be completed or removed before saving. */
export const isCustomFieldIncomplete = (f: CustomField) => (f.name.trim().length === 0) !== (f.value.trim().length === 0);

export const hasIncompleteCustomFields = (fields: CustomField[]) => fields.some(isCustomFieldIncomplete);

/** Trims every field and drops rows left entirely blank, so they never reach the database. */
export const cleanCustomFields = (fields: CustomField[]): CustomField[] =>
	fields.map((f) => ({ ...f, name: f.name.trim(), value: f.value.trim() })).filter((f) => f.name.length > 0 && f.value.length > 0);

/** Next unused id. Using `length` collides after a row is removed, which makes two rows edit together. */
export const nextCustomFieldId = (fields: CustomField[]) => fields.reduce((max, f) => Math.max(max, f.id), -1) + 1;
