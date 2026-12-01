import * as React from 'react';
import moment from 'moment';
import { CircleAlert, Download, FileArchive } from 'lucide-react';

import { useSnackbar } from '../lib/snackbar';
import { downloadDataExport, useSupabase } from '../lib/useSupabase';
import { DataExportType } from '../lib/useSupabase/types';

import { Button } from './ui/button';
import { Spinner } from './ui/spinner';

const formatSize = (bytes: number | null) => {
	if (!bytes) return undefined;
	if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
	return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

// One "Request my data" export in Settings > Privacy.
export default function DataExportRow({ dataExport }: { dataExport: DataExportType }) {
	const { client } = useSupabase();
	const { enqueueSnackbar } = useSnackbar();
	const [downloading, setDownloading] = React.useState<number | undefined>();

	const handleDownload = async (index: number) => {
		setDownloading(index);
		await downloadDataExport(client, dataExport, index)
			.catch((err) => enqueueSnackbar(`Unable to download your data! ${err.message}`, { variant: 'error' }))
			.finally(() => setDownloading(undefined));
	};

	const requested = `Requested ${moment(dataExport.created_at).format('MMM D, YYYY')}`;
	const parts = dataExport.files.length;

	if (dataExport.status === 'processing') {
		return (
			<div className='flex items-center gap-3 p-3 sm:p-4'>
				<span className='flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10'>
					<Spinner size={16} />
				</span>
				<div className='flex min-w-0 flex-1 flex-col'>
					<p className='text-sm font-medium'>Preparing your data…</p>
					<p className='text-xs text-muted-foreground'>We’ll send you a notification when it’s ready. {requested}.</p>
				</div>
			</div>
		);
	}

	if (dataExport.status === 'failed') {
		return (
			<div className='flex items-center gap-3 p-3 sm:p-4'>
				<span className='flex size-9 shrink-0 items-center justify-center rounded-lg bg-destructive/10 text-destructive [&_svg]:size-4'>
					<CircleAlert />
				</span>
				<div className='flex min-w-0 flex-1 flex-col'>
					<p className='text-sm font-medium text-destructive'>Something went wrong. Please try again.</p>
					<p className='text-xs text-muted-foreground'>{requested}.</p>
				</div>
			</div>
		);
	}

	const details = ['Ready', formatSize(dataExport.total_size), parts > 1 ? `${parts} parts` : undefined, `expires ${moment(dataExport.expires_at).fromNow()}`].filter(Boolean).join(' · ');

	return (
		<div className='flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:p-4'>
			<div className='flex min-w-0 flex-1 items-center gap-3'>
				<span className='flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary [&_svg]:size-4'>
					<FileArchive />
				</span>
				<div className='flex min-w-0 flex-1 flex-col'>
					<p className='text-sm font-medium'>{details}</p>
					<p className='text-xs text-muted-foreground'>
						{requested}.{parts > 1 && ' Extract every part into the same folder, then open index.html.'}
					</p>
				</div>
			</div>
			<div className='flex shrink-0 flex-wrap gap-2'>
				{dataExport.files.map((_, index) => (
					<Button key={index} variant='outline' size='sm' loading={downloading === index} disabled={downloading !== undefined} onClick={() => handleDownload(index)}>
						<Download />
						{parts > 1 ? `Part ${index + 1}` : 'Download'}
					</Button>
				))}
			</div>
		</div>
	);
}
