import React from 'react';
import { useParams } from 'react-router-dom';
import { useSnackbar } from '../lib/snackbar';

import { Check, Clock, Gift } from 'lucide-react';

import { FakeDelay, useRefreshItem, useSupabase, useUpdateItemStatus } from '../lib/useSupabase';
import { ItemStatuses, MemberItemType } from '../lib/useSupabase/types';

import { cn } from '../lib/utils';
import { Spinner } from './ui/spinner';
import { SimpleTooltip } from './ui/tooltip';

const STATUS_ICONS = {
	available: Gift,
	planned: Clock,
	purchased: Check,
} as const;

/** Static status chip for explaining the claim button (e.g. the claim tip on a member's page). Mirrors the real button. */
export function DemoStatusButton({
	variant,
	faded,
	size = 'default',
	children,
}: {
	variant: 'available' | 'planned' | 'purchased';
	faded?: boolean;
	size?: 'default' | 'sm';
	children: React.ReactNode;
}) {
	const Icon = STATUS_ICONS[variant];

	return (
		<span
			className={cn(
				'inline-flex shrink-0 items-center rounded-lg border font-medium uppercase',
				size === 'sm' ? 'h-6 gap-1 px-1.5 text-[11px]' : 'h-7 gap-1.5 px-2.5 text-xs',
				variant === 'available' && (faded ? 'border-status-available/50 text-status-available/50' : 'border-status-available text-status-available'),
				variant === 'planned' && (faded ? 'border-status-planned/50 text-status-planned/50' : 'border-status-planned text-status-planned'),
				variant === 'purchased' && (faded ? 'border-status-purchased/50 text-status-purchased/50' : 'border-status-purchased text-status-purchased')
			)}
		>
			<Icon className={size === 'sm' ? 'size-3' : 'size-3.5'} />
			{children}
		</span>
	);
}

export interface ItemStatusProps {
	index: number;
	item: MemberItemType;
	claimError: string | undefined;
	setClaimError(claimError: string | undefined): void;
}
export default function ItemStatus({ item, claimError, setClaimError }: ItemStatusProps) {
	const { enqueueSnackbar } = useSnackbar();
	const { user } = useSupabase();

	const { group: groupID, user: userID } = useParams();
	const user_id = userID?.split('_')[0] ?? userID!;
	const list_id = userID?.split('_')[1] ?? undefined;

	const refreshItem = useRefreshItem(groupID!, user_id, list_id);
	const updateItemStatus = useUpdateItemStatus(groupID!, user_id, list_id, item.shopping_item !== null);
	const handleUpdateItemStatus = async (status: ItemStatuses) => {
		await updateItemStatus.mutateAsync({ item_id: item.id, user_id: user.id, status: status }).catch(async (err) => {
			switch (err.code) {
				case '42501':
					enqueueSnackbar(`This item was just claimed by someone else!`, { variant: 'error' });
					setClaimError(`This item was just claimed by someone else!`);
					await FakeDelay(4000);
					await refreshItem.mutateAsync(item.id);
					break;

				default:
					enqueueSnackbar(`Unable to update item status! ${err.message}`, { variant: 'error' });
					break;
			}
		});
	};

	const claimedByOther = item.status?.user_id !== undefined && item.status?.user_id !== user.id;
	const isDisabled = claimError !== undefined || claimedByOther;

	/** Single source of truth for the claim button — label, tint, icon and what a click does next. */
	const statusMeta = (() => {
		switch (item.status?.status) {
			default:
				return { label: 'Available', tone: 'available' as const, next: ItemStatuses.planned, nextLabel: 'Mark as Planned' };
			case ItemStatuses.planned:
				return { label: 'Planned', tone: 'planned' as const, next: ItemStatuses.unavailable, nextLabel: 'Mark as Purchased' };
			case ItemStatuses.unavailable:
				return { label: 'Purchased', tone: 'purchased' as const, next: ItemStatuses.available, nextLabel: 'Mark as Available' };
		}
	})();

	// Faded + unclickable: someone else got here first. A live claim error is a different state — it keeps
	// the full-strength tint so the shake reads, and the label gets struck through instead.
	const taken = claimedByOther && !claimError;
	const takenLabel = 'Already claimed by someone else';

	const claimButton = () => {
		const Icon = STATUS_ICONS[statusMeta.tone];

		return (
			<button
				type='button'
				// The status cycles, so name the *next* action — this is the only cue on touch, where tooltips never fire.
				aria-label={taken ? takenLabel : statusMeta.nextLabel}
				aria-disabled={isDisabled || undefined}
				className={cn(
					'inline-flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold tracking-wide uppercase transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
					statusMeta.tone === 'available' && (taken ? 'border-status-available/50 text-status-available/50' : 'border-status-available text-status-available hover:bg-status-available/10'),
					statusMeta.tone === 'planned' && (taken ? 'border-status-planned/50 text-status-planned/50' : 'border-status-planned text-status-planned hover:bg-status-planned/10'),
					statusMeta.tone === 'purchased' && (taken ? 'border-status-purchased/50 text-status-purchased/50' : 'border-status-purchased text-status-purchased hover:bg-status-purchased/10'),
					claimError && 'error-shake',
					isDisabled ? 'cursor-not-allowed' : 'cursor-pointer'
				)}
				onClick={() => {
					if (isDisabled || updateItemStatus.isLoading) return;
					handleUpdateItemStatus(statusMeta.next);
				}}
			>
				{/* Spinner replaces the icon rather than joining it, so the button keeps its width mid-mutation. */}
				{updateItemStatus.isLoading ? <Spinner size={14} className='text-current' /> : <Icon className='size-3.5' />}
				<span className={cn(claimError && 'line-through')}>{statusMeta.label}</span>
			</button>
		);
	};

	return (
		<SimpleTooltip side='right' title={taken ? takenLabel : statusMeta.nextLabel}>
			{claimButton()}
		</SimpleTooltip>
	);
}
