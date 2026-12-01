import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import ReactGA from 'react-ga4';

import { Check, ChevronDown, ChevronRight } from 'lucide-react';

import { useChecklist, useGetProfile, useUpdateTour, type ChecklistStep } from '../../lib/useSupabase';
import { useSnackbar } from '../../lib/snackbar';
import { cn } from '../../lib/utils';

import { Button } from '../ui/button';
import { Collapse } from '../ui/collapse';
import { Spinner } from '../ui/spinner';

import { Confetti } from './Confetti';

const COLLAPSED_KEY = 'giftamizer-checklist-collapsed';

type Props = {
	/** `card` sits at the top of the Items page; `compact` lives in the sidebar's popover. */
	variant?: 'card' | 'compact';
	/** Called after a row navigates somewhere (the sidebar popover closes itself). */
	onNavigate?: () => void;
};

/**
 * The Getting Started checklist. Steps tick themselves off from real data (see
 * useChecklist), so it works however the user gets there - and existing users
 * start with their progress already filled in.
 */
export default function GettingStartedChecklist({ variant = 'card', onNavigate }: Props) {
	const navigate = useNavigate();
	const { enqueueSnackbar, closeSnackbar } = useSnackbar();

	const { data: profile } = useGetProfile();
	const { steps, doneCount, total, allDone, visible, isLoading } = useChecklist();
	const updateTour = useUpdateTour();

	const compact = variant === 'compact';

	const [collapsed, setCollapsed] = React.useState(() => {
		try {
			return localStorage.getItem(COLLAPSED_KEY) === 'true';
		} catch {
			return false;
		}
	});
	const toggleCollapsed = () => {
		setCollapsed((prev) => {
			try {
				localStorage.setItem(COLLAPSED_KEY, String(!prev));
			} catch {
				// localStorage unavailable
			}
			return !prev;
		});
	};

	// Celebrate (and count it) only when the last step is ticked off while we're watching - not on every visit.
	const wasAllDone = React.useRef<boolean | null>(null);
	const [justFinished, setJustFinished] = React.useState(false);
	React.useEffect(() => {
		if (isLoading) return;
		if (wasAllDone.current === false && allDone) {
			setJustFinished(true);
			if (!compact) ReactGA.event({ category: 'onboarding', action: 'Checklist Completed' });
		}
		wasAllDone.current = allDone;
	}, [allDone, isLoading, compact]);

	const hide = () => {
		updateTour.mutate({ checklist_hidden: true });

		if (allDone) return;

		ReactGA.event({ category: 'onboarding', action: 'Checklist Hidden', label: `${doneCount}/${total}` });
		enqueueSnackbar('Checklist hidden. You can bring it back from Settings.', {
			action: (key) => (
				<Button
					variant='ghost'
					size='sm'
					onClick={() => {
						updateTour.mutate({ checklist_hidden: false });
						closeSnackbar(key);
					}}
				>
					Undo
				</Button>
			),
		});
	};

	const go = (step: ChecklistStep) => {
		navigate(step.to);
		onNavigate?.();
	};

	if (!visible) return null;

	if (isLoading) {
		return compact ? (
			<div className='flex justify-center p-6'>
				<Spinner size={20} />
			</div>
		) : null;
	}

	if (allDone) {
		return (
			<div className={cn(!compact && 'mb-4 animate-in rounded-xl border border-primary/30 bg-primary/5 shadow-xs duration-300 fade-in')}>
				<div className='relative flex flex-col items-center gap-2 overflow-hidden px-6 py-6 text-center'>
					{justFinished && <Confetti />}
					<span className='text-4xl' aria-hidden>
						🎉
					</span>
					<p className='text-lg font-semibold'>You’re all set!</p>
					<p className='max-w-sm text-sm text-muted-foreground'>You’ve got the basics down. Happy gifting!</p>
					<Button size='sm' className='mt-2' onClick={hide}>
						Dismiss
					</Button>
				</div>
			</div>
		);
	}

	const showRows = compact || !collapsed;

	return (
		<section
			aria-label='Getting started'
			className={cn(!compact && 'mb-4 animate-in overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-xs duration-300 fade-in')}
		>
			<div className={cn('flex items-start gap-3', compact ? 'px-4 pt-4' : 'px-4 pt-4 sm:px-5')}>
				<div className='min-w-0 flex-1'>
					<p className='font-semibold'>Getting started</p>
					<p className='text-sm text-muted-foreground'>
						{profile?.first_name ? `${profile.first_name}, let’s` : 'Let’s'} finish setting up your account
					</p>
				</div>
				<span className='mt-0.5 shrink-0 text-sm font-medium text-muted-foreground'>
					{doneCount} of {total}
				</span>
				{!compact && (
					<button
						type='button'
						onClick={toggleCollapsed}
						aria-expanded={!collapsed}
						aria-label={collapsed ? 'Show checklist' : 'Collapse checklist'}
						className='-mt-1 -mr-1 flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50'
					>
						<ChevronDown className={cn('size-4 transition-transform duration-200', collapsed && '-rotate-90')} />
					</button>
				)}
			</div>

			<SegmentedProgress done={doneCount} total={total} className={cn('mt-3', compact ? 'px-4' : 'px-4 sm:px-5', !showRows && 'mb-4')} />

			<Collapse in={showRows}>
				<ul className={cn('grid gap-0.5 px-2 pt-3', !compact && 'md:grid-cols-2 md:gap-x-2 sm:px-3')}>
					{steps.map((step) => (
						<li key={step.id}>
							<ChecklistRow step={step} compact={compact} onClick={() => go(step)} />
						</li>
					))}
				</ul>

				<div className={cn('flex justify-center pt-1 pb-2', compact && 'border-t border-border pt-2')}>
					<Button variant='link' size='sm' className='text-muted-foreground' onClick={hide}>
						Hide this
					</Button>
				</div>
			</Collapse>
		</section>
	);
}

function ChecklistRow({ step, compact, onClick }: { step: ChecklistStep; compact: boolean; onClick: () => void }) {
	const body = (
		<>
			<span
				className={cn('flex shrink-0 items-center justify-center rounded-lg bg-muted', compact ? 'size-8 text-base' : 'size-10 text-xl', step.done && 'opacity-60 grayscale')}
				aria-hidden
			>
				{step.emoji}
			</span>

			<span className='flex min-w-0 flex-1 flex-col'>
				<span className={cn('text-sm font-medium', step.done && 'text-muted-foreground line-through decoration-muted-foreground/60')}>{step.title}</span>
				{!step.done && <span className={cn('text-muted-foreground', compact ? 'text-xs' : 'text-xs sm:text-sm')}>{step.description}</span>}
			</span>

			{step.done ? (
				<span className='flex size-6 shrink-0 animate-in items-center justify-center rounded-full bg-primary text-primary-foreground duration-300 zoom-in-50'>
					<Check className='size-3.5' strokeWidth={3} />
					<span className='sr-only'>Done</span>
				</span>
			) : (
				<span className='relative flex size-6 shrink-0 items-center justify-center rounded-full border-2 border-border text-muted-foreground transition-colors group-hover:border-primary group-hover:text-primary'>
					<ChevronRight className='size-3.5 opacity-0 transition-opacity group-hover:opacity-100' />
				</span>
			)}
		</>
	);

	const className = cn('flex w-full items-center gap-3 rounded-lg text-left', compact ? 'px-2 py-2' : 'px-2 py-2.5 sm:px-3');

	if (step.done) return <div className={className}>{body}</div>;

	return (
		<button
			type='button'
			onClick={onClick}
			className={cn(className, 'group cursor-pointer transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50', step.blocked && 'opacity-60')}
		>
			{body}
		</button>
	);
}

/** One segment per step, filled up to `done`, with a check badge riding the leading edge (like a stepper). */
function SegmentedProgress({ done, total, className }: { done: number; total: number; className?: string }) {
	return (
		<div className={className}>
			<div
				className='relative flex gap-1'
				role='progressbar'
				aria-valuemin={0}
				aria-valuemax={total}
				aria-valuenow={done}
				aria-label={`${done} of ${total} steps done`}
			>
				{Array.from({ length: total }, (_, i) => (
					<span key={i} className={cn('h-2 flex-1 rounded-full transition-colors duration-500', i < done ? 'bg-primary' : 'bg-muted')} />
				))}

				{done > 0 && done < total && (
					<span
						className='absolute top-1/2 flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-card bg-primary text-primary-foreground shadow-sm transition-[left] duration-500'
						style={{ left: `calc(${(done / total) * 100}% - 2px)` }}
						aria-hidden
					>
						<Check className='size-3' strokeWidth={3} />
					</span>
				)}
			</div>
		</div>
	);
}
