import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SupabaseClient } from '@supabase/supabase-js';

// Google Analytics
import ReactGA from 'react-ga4';

import { useSupabase } from './useSupabase';
import { DataExportType } from '../types';
import { Directory, Filesystem } from '@capacitor/filesystem';
import { FileTransfer } from '@capacitor/file-transfer';
import { Share } from '@capacitor/share';
import { isNative } from '../../platform';

export const DATA_EXPORTS_QUERY_KEY = ['data_exports'];

// How often to check on an export that's still being prepared.
const PROCESSING_POLL_MS = 3000;

// Exports from the last 14 days (expired ones can't be downloaded and are
// deleted by the backend's daily cleanup).
export const useGetDataExports = () => {
	const { client, user } = useSupabase();

	return useQuery({
		queryKey: DATA_EXPORTS_QUERY_KEY,
		queryFn: async (): Promise<DataExportType[]> => {
			const { data, error } = await client
				.from('data_exports')
				.select('*')
				.eq('user_id', user.id)
				.gt('expires_at', new Date().toISOString())
				.order('created_at', { ascending: false });
			if (error) throw error;
			return data as DataExportType[];
		},
		// Only poll while an export is being prepared.
		refetchInterval: (data) => (data?.some((e) => e.status === 'processing') ? PROCESSING_POLL_MS : false),
	});
};

export const useRequestDataExport = () => {
	const { client } = useSupabase();
	const queryClient = useQueryClient();

	return useMutation(
		async (): Promise<DataExportType> => {
			const { data, error } = await client.functions.invoke('export/request', { body: {} });
			if (error) {
				// The function explains itself (e.g. 409: an export is already being prepared).
				let message = error.message;
				try {
					const body = await (error as any).context?.json();
					if (typeof body?.message === 'string') message = body.message;
				} catch {
					// keep the default message
				}
				throw new Error(message);
			}
			return data as DataExportType;
		},
		{
			onSuccess: (dataExport) => {
				ReactGA.event({ category: 'account', action: 'Request Data Export' });
				queryClient.setQueryData(DATA_EXPORTS_QUERY_KEY, (prev: DataExportType[] | undefined) => [dataExport, ...(prev ?? []).filter((e) => e.id !== dataExport.id)]);
			},
			// Pick up whatever the server has (e.g. the export another tab started).
			onError: () => queryClient.invalidateQueries(DATA_EXPORTS_QUERY_KEY),
		}
	);
};

export const dataExportFileName = (dataExport: DataExportType, index: number) => {
	const base = `giftamizer-export-${dataExport.created_at.slice(0, 10)}`;
	return dataExport.files.length > 1 ? `${base}-part-${index + 1}-of-${dataExport.files.length}.zip` : `${base}.zip`;
};

// Downloads one ZIP part. The URL is signed by the browser's own session, so
// storage's RLS checks it's the user's own, ready, unexpired export.
export const downloadDataExport = async (client: SupabaseClient, dataExport: DataExportType, index: number) => {
	const file = dataExport.files[index];
	if (!file) throw new Error('That part of your export no longer exists.');

	const { data, error } = await client.storage.from('exports').createSignedUrl(file.path, 60, { download: dataExportFileName(dataExport, index) });
	if (error) throw error;

	ReactGA.event({ category: 'account', action: 'Download Data Export' });

	if (isNative) {
		// Navigating the app to a ZIP URL would replace the whole UI. Save it to the app's cache
		// and hand it to the share sheet instead ("Save to Files", Drive, AirDrop...).
		const name = dataExportFileName(dataExport, index);
		const { uri } = await Filesystem.getUri({ directory: Directory.Cache, path: name });
		await FileTransfer.downloadFile({ url: data.signedUrl, path: uri });
		await Share.share({ files: [uri], dialogTitle: 'Save your Giftamizer data' });
		return;
	}

	window.location.assign(data.signedUrl);
};
