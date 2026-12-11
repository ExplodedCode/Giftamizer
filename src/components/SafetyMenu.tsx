import * as React from 'react';

import { Ban, EllipsisVertical, Flag, UserCheck } from 'lucide-react';

import { useSnackbar } from '../lib/snackbar';
import { useBlockedUserIds, useSupabase, useUnblockUser } from '../lib/useSupabase';
import { errorMessage } from '../lib/contentFilter';
import { cn } from '../lib/utils';

import BlockUserDialog from './BlockUserDialog';
import ReportDialog, { ReportTarget } from './ReportDialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from './ui/dropdown-menu';

export interface SafetyMenuReport extends ReportTarget {
	/** Menu text, e.g. "Report item". */
	label: string;
}

export interface SafetyMenuProps {
	reports?: SafetyMenuReport[];
	/** The person behind the content, offered as Block / Unblock. */
	person?: { id: string; name: string };
	/** `overlay` sits on top of a photo (member cards). */
	variant?: 'default' | 'overlay';
	className?: string;
	onBlocked?: () => void;
}

/** ⋮ menu with Report and Block actions for content someone else made. Renders nothing for your own. */
export default function SafetyMenu({ reports = [], person, variant = 'default', className, onBlocked }: SafetyMenuProps) {
	const { user } = useSupabase();
	const { enqueueSnackbar } = useSnackbar();

	const blockedIds = useBlockedUserIds();
	const unblockUser = useUnblockUser();

	const [reporting, setReporting] = React.useState<SafetyMenuReport | null>(null);
	const [reportOpen, setReportOpen] = React.useState(false);
	const [blockOpen, setBlockOpen] = React.useState(false);

	const showPerson = !!person && person.id !== user.id;
	const visibleReports = reports.filter((r) => r.userId !== user.id);
	if (!showPerson && visibleReports.length === 0) return null;

	const blocked = showPerson && blockedIds.has(person!.id);

	const handleUnblock = async () => {
		try {
			await unblockUser.mutateAsync(person!.id);
			enqueueSnackbar(`You unblocked ${person!.name}.`, { variant: 'success' });
		} catch (err) {
			enqueueSnackbar(`Unable to unblock ${person!.name}. ${errorMessage(err)}`, { variant: 'error' });
		}
	};

	return (
		<>
			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<button
						type='button'
						aria-label='More options'
						onClick={(e) => e.stopPropagation()}
						className={cn(
							'flex size-9 cursor-pointer items-center justify-center rounded-lg transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
							variant === 'overlay' ? 'bg-black/50 text-white hover:bg-black/70' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
							className
						)}
					>
						<EllipsisVertical className='size-5' />
					</button>
				</DropdownMenuTrigger>

				<DropdownMenuContent align='end' onClick={(e) => e.stopPropagation()}>
					{visibleReports.map((r) => (
						<DropdownMenuItem
							key={`${r.type}-${r.id}`}
							onClick={() => {
								setReporting(r);
								setReportOpen(true);
							}}
						>
							<Flag />
							{r.label}
						</DropdownMenuItem>
					))}

					{showPerson && visibleReports.length > 0 && <DropdownMenuSeparator />}

					{showPerson &&
						(blocked ? (
							<DropdownMenuItem disabled={unblockUser.isLoading} onClick={handleUnblock}>
								<UserCheck />
								Unblock {person!.name}
							</DropdownMenuItem>
						) : (
							<DropdownMenuItem variant='destructive' onClick={() => setBlockOpen(true)}>
								<Ban />
								Block {person!.name}
							</DropdownMenuItem>
						))}
				</DropdownMenuContent>
			</DropdownMenu>

			{reporting && <ReportDialog open={reportOpen} onOpenChange={setReportOpen} target={reporting} />}

			{showPerson && <BlockUserDialog open={blockOpen} onOpenChange={setBlockOpen} userId={person!.id} name={person!.name} onBlocked={onBlocked} />}
		</>
	);
}
