/**
 * Objectionable text is rejected by the database (Giftamizer-Supabase 0028:
 * the enforce_clean_text() trigger on profiles, items, lists and groups), which
 * raises `objectionable_content`. These helpers turn that into a message people
 * can act on, wherever a save handler shows an error.
 */

export const OBJECTIONABLE_CONTENT_MESSAGE = 'That text includes language that isn’t allowed in Giftamizer. Please reword it.';

export function isObjectionableError(err: unknown): boolean {
	const message = typeof err === 'string' ? err : (err as { message?: unknown } | null)?.message;
	return typeof message === 'string' && message.includes('objectionable_content');
}

/** The error's message, or the friendly one when the word filter rejected the save. */
export function errorMessage(err: unknown): string {
	if (isObjectionableError(err)) return OBJECTIONABLE_CONTENT_MESSAGE;
	const message = typeof err === 'string' ? err : (err as { message?: unknown } | null)?.message;
	// raised by report_content (0028): at most 30 reports a day
	if (typeof message === 'string' && message.includes('report_limit_reached')) return 'You’ve sent a lot of reports today. Please try again tomorrow, or email us.';
	return typeof message === 'string' ? message : String(err);
}
