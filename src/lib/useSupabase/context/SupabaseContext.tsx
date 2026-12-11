import React from 'react';

import type { SupabaseClient, User } from '@supabase/supabase-js';
import { SupabaseContextType } from '../types';
import { useQueryClient } from '@tanstack/react-query';
import { clearSignedUrlCache } from '../storageUrls';

export const SupabaseContext = React.createContext<SupabaseContextType>({
	sb: null,
	user: undefined,
	setUser: undefined,
});

/**
 * SupabaseContextProvider is a context provider giving access to the supabase client to child along the React tree
 *  You should pass to it an authenticated supabase client see https://supabase.io/docs/client/initializing for details
 * ```typescript
 * <SupabaseContextProvider client={supabase}>
 *    <App />
 * </SupabaseContextProvider>
 * ```
 */

export const SupabaseContextProvider: React.FC<{ client: SupabaseClient; children: React.JSX.Element }> = ({ client, children }) => {
	const [user, setUser] = React.useState<User | null | undefined>();
	const queryClient = useQueryClient();
	const signedInAs = React.useRef<string | null>(null);

	React.useEffect(() => {
		let active = true;

		client.auth.getSession().then(({ data, error }) => {
			if (!active) return;
			if (error) {
				client.removeAllChannels();
				setUser(null);
			} else {
				setUser(data.session?.user ?? null);
			}
		});

		const { data: listener } = client.auth.onAuthStateChange((event, session) => {
			if (event === 'SIGNED_OUT') {
				client.removeAllChannels();
				queryClient.removeQueries(); // invalidate cache
				clearSignedUrlCache();
				setUser(null);
			} else if (event === 'SIGNED_IN' || event === 'USER_UPDATED') {
				// Signed in as someone else without signing out first (the dev account
				// switcher): drop the previous person's subscriptions and URLs too. The
				// query cache itself is wiped in index.tsx.
				if (signedInAs.current && session && session.user.id !== signedInAs.current) {
					client.removeAllChannels();
					clearSignedUrlCache();
				}
				// supabase-js repeats SIGNED_IN when a tab regains focus. Keep the same
				// user object then, so effects that depend on `user` don't refetch.
				setUser((prev) => (event === 'SIGNED_IN' && prev?.id === session?.user.id ? prev : (session?.user ?? null)));
			}
			signedInAs.current = event === 'SIGNED_OUT' ? null : session?.user.id ?? signedInAs.current;
		});

		return () => {
			active = false;
			listener.subscription.unsubscribe();
		};
	}, [client, queryClient]);

	return (
		<SupabaseContext.Provider
			value={{
				user,
				setUser,
				sb: client,
			}}
		>
			{children}
		</SupabaseContext.Provider>
	);
};
