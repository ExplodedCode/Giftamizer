import * as React from 'react';
import { Sparkles, X } from 'lucide-react';

import { useDemo } from '../lib/demo/DemoContext';
import { Button } from './ui/button';
import { ConfirmDialog } from './ui/confirm-dialog';

/** Asks before leaving the demo, which throws away everything in it. */
export function DemoExitDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
	const { exit } = useDemo();
	const [leaving, setLeaving] = React.useState(false);

	return (
		<ConfirmDialog
			open={open}
			onOpenChange={onOpenChange}
			title='Leave the demo?'
			description='Everything you added or changed in the demo will be cleared. To keep it, create a free account instead.'
			confirmText='Leave demo'
			cancelText='Stay'
			destructive
			loading={leaving}
			onConfirm={() => {
				setLeaving(true);
				exit();
			}}
		/>
	);
}

/** Shown above every page while the app runs on demo data (lib/demo). */
export default function DemoBanner() {
	const { isDemo, convert } = useDemo();
	const [exitOpen, setExitOpen] = React.useState(false);
	const [converting, setConverting] = React.useState(false);

	if (!isDemo) return null;

	const handleConvert = () => {
		setConverting(true);
		convert().catch(() => setConverting(false));
	};

	return (
		<div role='status' className='flex shrink-0 items-center gap-2 border-b border-primary/20 bg-primary/10 py-2 pr-[max(0.75rem,var(--sar))] pl-[max(0.75rem,var(--sal))] text-sm md:px-4'>
			<Sparkles className='size-4 shrink-0 text-primary' aria-hidden />
			<p className='min-w-0 flex-1 truncate'>
				<span className='font-semibold'>Demo mode</span>
				<span className='hidden text-muted-foreground sm:inline'> · You’re exploring with sample data. Nothing is saved to Giftamizer.</span>
			</p>
			<Button size='sm' loading={converting} onClick={handleConvert}>
				<span className='sm:hidden'>Sign up</span>
				<span className='hidden sm:inline'>Create free account</span>
			</Button>
			<Button size='sm' variant='ghost' className='hidden sm:inline-flex' onClick={() => setExitOpen(true)}>
				Exit demo
			</Button>
			<Button size='icon-sm' variant='ghost' aria-label='Exit demo' className='sm:hidden' onClick={() => setExitOpen(true)}>
				<X />
			</Button>
			<DemoExitDialog open={exitOpen} onOpenChange={setExitOpen} />
		</div>
	);
}
