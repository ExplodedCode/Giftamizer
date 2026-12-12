import * as React from 'react';
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js';

import { useSupabase } from './useSupabase';
import { isDemoClient } from '../../demo/flag';

type ChangeEvent = '*' | 'INSERT' | 'UPDATE' | 'DELETE';

export type RealtimeOptions = {
	table: string;
	event?: ChangeEvent;
	filter?: string;
	schema?: string;
	/** skip subscribing (e.g. while an id isn't known yet) */
	enabled?: boolean;
};

let channelSeq = 0;

/**
 * Subscribe to Postgres changes for the lifetime of the calling component.
 *
 * The channel is created in an effect and removed on cleanup, and each hook instance gets its
 * own channel topic. supabase-js hands back the existing channel when a topic is reused, and
 * adding a `postgres_changes` callback to a channel that's already subscribed throws, so
 * subscribing from the render body or sharing a topic between components breaks.
 */
export function useRealtime<T extends { [key: string]: any } = { [key: string]: any }>(
	{ table, event = '*', filter, schema = 'public', enabled = true }: RealtimeOptions,
	handler: (payload: RealtimePostgresChangesPayload<T>) => void
) {
	const { client } = useSupabase();

	// keep the latest handler without resubscribing every render
	const handlerRef = React.useRef(handler);
	React.useEffect(() => {
		handlerRef.current = handler;
	});

	React.useEffect(() => {
		// the demo (lib/demo) has no server to push changes, and every change is the user's own
		if (!enabled || isDemoClient(client)) return;

		const topic = `${schema}:${table}${filter ? `:${filter}` : ''}#${++channelSeq}`;
		const channel = client
			.channel(topic)
			.on('postgres_changes', { event: event as '*', schema, table, filter }, (payload) => handlerRef.current(payload as RealtimePostgresChangesPayload<T>))
			.subscribe();

		return () => {
			client.removeChannel(channel);
		};
	}, [client, enabled, event, filter, schema, table]);
}
