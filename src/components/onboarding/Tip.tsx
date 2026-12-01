import * as React from 'react';
import { Lightbulb, X } from 'lucide-react';

import { useGetTour, useUpdateTour } from '../../lib/useSupabase';
import { TipId } from '../../lib/useSupabase/types';
import { cn } from '../../lib/utils';
import { Collapse } from '../ui/collapse';

type TipProps = {
	/** Stored in `profiles.tour` once dismissed, so each tip is only ever shown until closed. */
	id: TipId;
	title: React.ReactNode;
	children?: React.ReactNode;
	className?: string;
};

/**
 * A one-time inline hint, rendered in the normal page flow right where the
 * concept first comes up. It never floats over, dims or blocks anything, and
 * the X hides it for good (Settings -> Help -> Reset tips brings it back).
 */
export function Tip({ id, title, children, className }: TipProps) {
	const { data: tour, isLoading } = useGetTour();
	const updateTour = useUpdateTour();

	const show = !isLoading && !!tour && !tour[id];

	return (
		<Collapse in={show} unmountOnExit>
			<div role='note' className={cn('flex gap-3 rounded-xl border border-primary/20 bg-primary/5 p-3 pr-2 text-sm', className)}>
				{/* Desktop: icon in its own column. Mobile: inline with the title, so the body gets the full width. */}
				<span className='hidden size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary sm:flex'>
					<Lightbulb className='size-4' />
				</span>
				<div className='flex min-w-0 flex-1 flex-col gap-2 pt-1 sm:gap-1.5 sm:pt-1.5'>
					<p className='flex items-start gap-2 leading-snug font-medium'>
						<Lightbulb className='mt-0.5 size-4 shrink-0 text-primary sm:hidden' />
						<span>{title}</span>
					</p>
					{children && <div className='flex flex-col gap-2 text-muted-foreground'>{children}</div>}
				</div>
				<button
					type='button'
					aria-label='Dismiss tip'
					onClick={() => updateTour.mutate({ [id]: true })}
					className='flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-primary/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50'
				>
					<X className='size-4' />
				</button>
			</div>
		</Collapse>
	);
}
