import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

// Google Analytics
import ReactGA from 'react-ga4';

import { useSupabase } from './useSupabase';
import { ProfileType } from '../types';
import { dataUrlToFile } from '../utils';
import { useGetItems } from './useItems';
import { getSignedUrl, invalidateSignedUrls } from '../storageUrls';

const QUERY_KEY = ['profile'];

export const useGetProfile = () => {
	const { client, user } = useSupabase();

	return useQuery({
		queryKey: QUERY_KEY,
		queryFn: async (): Promise<ProfileType> => {
			const { data, error } = await client
				.from('profiles')
				.select(
					`*,
					roles:user_roles(
						roles
					)`,
				)
				.eq('user_id', user.id)
				.single();
			if (error) throw error;
			var profile = data as unknown as ProfileType;

			//#region Download avatar for social provider logins
			await client.auth.getSession().then(async ({ data: sessionData, error }) => {
				if (!profile.avatar_token && profile.avatar_token !== -1) {
					user.app_metadata.providers?.every(async (provider: string) => {
						let img;
						if (provider === 'google') {
							const url = `${user.identities?.find((i) => i.provider === 'google')?.identity_data?.avatar_url.split('=')[0]}=s512`;
							const { data, error } = await client.functions.invoke('social-avatar', {
								body: {
									user_id: user.id,
									url: url,
								},
							});
							if (error) console.log(error);
							img = data;
						}

						// upload image
						if (img) {
							const { error: imageError } = await client.storage.from('avatars').upload(`${user.id}`, await dataUrlToFile(img, 'avatar'), {
								cacheControl: '3600',
								upsert: true,
							});
							if (imageError) {
								console.log(imageError);
							} else {
								invalidateSignedUrls('avatars', [user.id]);
								await client
									.from('profiles')
									.update({
										avatar_token: Date.now(),
									})
									.eq('user_id', user.id);
							}
						}
					});
				}
			});
			//#endregion

			// @ts-ignore
			profile.image = profile.avatar_token && profile.avatar_token !== -1 ? await getSignedUrl(client, 'avatars', `${user.id}`, profile.avatar_token) : undefined;

			return profile as ProfileType;
		},
		onError: () => {
			client.auth.signOut();
		},
	});
};

export const useUpdateProfile = () => {
	const queryClient = useQueryClient();
	const { client, user } = useSupabase();

	const { refetch } = useGetItems();

	return useMutation(
		async (update: Omit<ProfileType, 'user_id' | 'email'>): Promise<ProfileType> => {
			const { error, data } = await client
				.from('profiles')
				.update({
					first_name: update.first_name,
					last_name: update.last_name,
					bio: update.bio,
					home: update.home,
					enable_feed: update.enable_feed,
					enable_lists: update.enable_lists,
					enable_archive: update.enable_archive,
					enable_trash: update.enable_trash,
					enable_snowfall: update.enable_snowfall,
					email_promotional: update.email_promotional,
					email_invites: update.email_invites,
					// only touch the token when the photo really changes (a new upload, or removal) - it drives the Feed's "updated their photo" event
					...(update.image?.startsWith('data:') ? { avatar_token: Date.now() } : update.image ? {} : { avatar_token: -1 }),
				})
				.eq('user_id', user.id)
				.select(
					`*,
					roles:user_roles(
						roles
					)`,
				)
				.single();
			if (error) throw error;
			var profile = data as unknown as ProfileType;

			// upload image if exists
			if (update?.image?.startsWith('data:') && data) {
				const { error: imageError } = await client.storage.from('avatars').upload(`${user.id}`, await dataUrlToFile(update.image, 'avatar'), {
					cacheControl: '3600',
					upsert: true,
				});
				if (imageError) throw imageError;
				invalidateSignedUrls('avatars', [user.id]);

				profile.image = update.image;
			} else if (profile.avatar_token === null || profile.avatar_token === -1) {
				invalidateSignedUrls('avatars', [user.id]);
				profile.image = undefined;
			} else {
				profile.image = update.image;
			}

			return profile as ProfileType;
		},
		{
			onSuccess: (update: ProfileType) => {
				// Google Analytics
				ReactGA.event({
					category: 'profile',
					action: 'Update Profile',
				});

				refetch();
				queryClient.setQueryData(QUERY_KEY, () => update);
			},
		},
	);
};

export type ProfileFeatures = Partial<Pick<ProfileType, 'enable_lists' | 'enable_archive' | 'enable_trash'>>;

/**
 * Writes only the given feature switches - unlike useUpdateProfile, which PATCHes
 * the whole row (and treats a missing image as "photo removed").
 */
export const useUpdateProfileFeatures = () => {
	const queryClient = useQueryClient();
	const { client, user } = useSupabase();

	const { refetch } = useGetItems();

	return useMutation(
		async (features: ProfileFeatures): Promise<ProfileFeatures> => {
			const { error } = await client.from('profiles').update(features).eq('user_id', user.id);
			if (error) throw error;

			return features;
		},
		{
			onSuccess: (features) => {
				ReactGA.event({
					category: 'profile',
					action: 'Update Profile Features',
				});

				// Turning Archive/Trash off restores those items (a DB trigger), and Lists changes how items load
				refetch();
				queryClient.setQueryData<ProfileType | undefined>(QUERY_KEY, (prev) => (prev ? { ...prev, ...features } : prev));
			},
		},
	);
};

/** Uploads a new profile photo (a cropped `data:` URL) without touching any other profile field. */
export const useUpdateAvatar = () => {
	const queryClient = useQueryClient();
	const { client, user } = useSupabase();

	return useMutation(
		async (dataUrl: string): Promise<string> => {
			const { error: imageError } = await client.storage.from('avatars').upload(`${user.id}`, await dataUrlToFile(dataUrl, 'avatar'), {
				cacheControl: '3600',
				upsert: true,
			});
			if (imageError) throw imageError;
			invalidateSignedUrls('avatars', [user.id]);

			// bump the token so other clients re-sign the URL (it also drives the Feed's "updated their photo" event)
			const avatar_token = Date.now();
			const { error } = await client.from('profiles').update({ avatar_token }).eq('user_id', user.id);
			if (error) throw error;

			queryClient.setQueryData<ProfileType | undefined>(QUERY_KEY, (prev) => (prev ? { ...prev, avatar_token, image: dataUrl } : prev));
			return dataUrl;
		},
		{
			onSuccess: () => {
				ReactGA.event({
					category: 'profile',
					action: 'Update Avatar',
				});
			},
		},
	);
};
