import * as React from 'react';

import { cn } from '../../lib/utils';

type EmptyStateProps = {
	icon: React.ReactNode;
	title: React.ReactNode;
	description?: React.ReactNode;
	/** Buttons / links shown under the text - usually the one action that fills this page. */
	actions?: React.ReactNode;
	className?: string;
};

/** Friendly "nothing here yet" panel: an icon, one line on what belongs here, and how to get it there. */
function EmptyState({ icon, title, description, actions, className }: EmptyStateProps) {
	return (
		<div className={cn('mx-auto mt-16 flex max-w-md animate-in flex-col items-center px-4 text-center duration-300 fade-in', className)}>
			<span className='mb-4 flex size-16 items-center justify-center rounded-full bg-primary/10 text-primary [&_svg]:size-7'>{icon}</span>
			<p className='mb-1 text-xl font-semibold'>{title}</p>
			{description && <p className='text-sm text-muted-foreground'>{description}</p>}
			{actions && <div className='mt-5 flex flex-wrap items-center justify-center gap-2'>{actions}</div>}
		</div>
	);
}

export { EmptyState };
