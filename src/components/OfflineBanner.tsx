import { WifiOff } from 'lucide-react';

import { useOnline } from '../lib/connectivity';

/** Shown under the header while the app has no connection and is read-only. */
export default function OfflineBanner() {
	const online = useOnline();
	if (online) return null;

	return (
		<div role='status' className='sticky top-[calc(3.5rem+var(--sat))] z-30 flex items-center justify-center gap-2 border-b border-border bg-muted px-4 py-2 text-sm text-muted-foreground'>
			<WifiOff className='size-4 shrink-0' aria-hidden />
			<span>You're offline. You can look around, but changes are off until you reconnect.</span>
		</div>
	);
}
