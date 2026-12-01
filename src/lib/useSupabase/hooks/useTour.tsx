import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useSupabase } from './useSupabase';
import { TourSteps } from '../types';

export const TOUR_QUERY_KEY = ['tour'];

/** Onboarding state (`profiles.tour`): the welcome dialog, checklist and tips. See `TourSteps`. */
export const useGetTour = () => {
	const { client, user } = useSupabase();

	return useQuery({
		queryKey: TOUR_QUERY_KEY,
		queryFn: async (): Promise<TourSteps> => {
			const { data, error } = await client
				.from('profiles')
				.select(
					`user_id,
					tour`
				)
				.eq('user_id', user.id)
				.single();
			if (error) throw error;

			return (data?.tour ?? {}) as TourSteps;
		},
	});
};

export const useUpdateTour = () => {
	const queryClient = useQueryClient();
	const { client, user } = useSupabase();

	return useMutation(
		async (tour: TourSteps): Promise<TourSteps> => {
			// Merge into the cache before awaiting the write. The UI then updates
			// immediately, and a second write that starts while this one is still in
			// flight reads the updated keys instead of silently dropping them.
			const nextTour: TourSteps = { ...(queryClient.getQueryData<TourSteps>(TOUR_QUERY_KEY) ?? {}), ...tour };
			queryClient.setQueryData(TOUR_QUERY_KEY, nextTour);

			const { data, error } = await client
				.from('profiles')
				.update({
					tour: nextTour,
				})
				.eq('user_id', user.id)
				.select(
					`user_id,
					tour`
				)
				.single();
			if (error) throw error;

			return data?.tour as TourSteps;
		},
		{
			onSuccess: (tour: TourSteps) => {
				// Merge rather than replace - a concurrent write may already have
				// advanced the cache past what this response reflects.
				queryClient.setQueryData<TourSteps>(TOUR_QUERY_KEY, (previous) => ({ ...previous, ...tour }));
			},
		}
	);
};
