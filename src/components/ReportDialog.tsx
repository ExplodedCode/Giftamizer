import * as React from 'react';
import { useNavigate } from 'react-router-dom';

import { useSnackbar } from '../lib/snackbar';
import { REPORT_REASONS, ReportReason, ReportTargetType, useLeaveGroup, useReportContent } from '../lib/useSupabase';
import { errorMessage } from '../lib/contentFilter';

import { Button } from './ui/button';
import { LabeledCheckbox } from './ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';
import { FormField } from './ui/form-field';
import { RadioGroup, RadioGroupItem } from './ui/radio-group';
import { Textarea } from './ui/textarea';

export interface ReportTarget {
	type: ReportTargetType;
	/** Item id, list id, group id or user id. */
	id: string;
	/** Who owns the content. For a user report, the user. */
	userId?: string;
	/** The group it was seen in. */
	groupId?: string;
	/** Shown in the dialog: the item's, list's, group's or person's name. */
	name: string;
}

const NOUN: Record<ReportTargetType, string> = {
	user: 'person',
	item: 'item',
	list: 'list',
	group: 'group',
};

export interface ReportDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	target: ReportTarget;
}

/**
 * Report content to us. Reports are logged for review, and whatever was
 * reported is hidden from the reporter right away. Reporting a person also
 * blocks them; a group can't be hidden while you're in it, so reporting one
 * offers to leave it.
 */
export default function ReportDialog({ open, onOpenChange, target }: ReportDialogProps) {
	const navigate = useNavigate();
	const { enqueueSnackbar } = useSnackbar();

	const reportContent = useReportContent();
	const leaveGroup = useLeaveGroup();

	const [reason, setReason] = React.useState<ReportReason | ''>('');
	const [details, setDetails] = React.useState('');
	const [leave, setLeave] = React.useState(true);

	React.useEffect(() => {
		if (open) {
			setReason('');
			setDetails('');
			setLeave(true);
		}
	}, [open]);

	const loading = reportContent.isLoading || leaveGroup.isLoading;
	const noun = NOUN[target.type];

	const handleSubmit = async () => {
		if (!reason) return;

		try {
			await reportContent.mutateAsync({
				target_type: target.type,
				target_id: target.id,
				target_user_id: target.userId ?? null,
				group_id: target.groupId ?? null,
				reason,
				details,
			});
		} catch (err) {
			enqueueSnackbar(`Unable to send your report. ${errorMessage(err)}`, { variant: 'error' });
			return;
		}

		onOpenChange(false);

		if (target.type === 'group' && leave) {
			try {
				await leaveGroup.mutateAsync(target.id);
				navigate('/groups');
				enqueueSnackbar('Thanks for reporting this group. You’ve left it.', { variant: 'success' });
			} catch (err) {
				enqueueSnackbar(`Thanks for reporting this group. We couldn’t take you out of it: ${errorMessage(err)}`, { variant: 'warning' });
			}
			return;
		}

		enqueueSnackbar(target.type === 'group' ? 'Thanks for reporting this group. We’ll review it.' : 'Thanks for reporting. You won’t see this anymore.', { variant: 'success' });
	};

	return (
		<Dialog open={open} onOpenChange={(next) => !loading && onOpenChange(next)}>
			<DialogContent size='sm' dismissible={!loading}>
				<DialogHeader>
					<DialogTitle>Report {target.name || `this ${noun}`}</DialogTitle>
					<DialogDescription>
						{target.type === 'user'
							? 'We’ll review your report. You’ll also stop seeing this person’s profile, lists, items and activity. They won’t be told.'
							: target.type === 'group'
							? 'We’ll review your report. Nobody in the group is told who reported it.'
							: `We’ll review your report, and you won’t see this ${noun} anymore. Nobody is told who reported it.`}
					</DialogDescription>
				</DialogHeader>

				<div className='flex flex-col gap-4'>
					<RadioGroup value={reason} onValueChange={(value) => setReason(value as ReportReason)} aria-label='Why are you reporting this?'>
						{REPORT_REASONS.map((r) => (
							<label key={r.value} className='flex cursor-pointer items-center gap-2 text-sm'>
								<RadioGroupItem value={r.value} disabled={loading} />
								{r.label}
							</label>
						))}
					</RadioGroup>

					<FormField label='Anything else we should know?' htmlFor='report-details' helperText={`${details.length}/500`}>
						<Textarea id='report-details' value={details} maxLength={500} rows={3} disabled={loading} onChange={(e) => setDetails(e.target.value)} />
					</FormField>

					{target.type === 'group' && (
						<LabeledCheckbox label='Also leave this group' checked={leave} disabled={loading} onCheckedChange={(checked) => setLeave(checked === true)} />
					)}
				</div>

				<DialogFooter>
					<Button variant='ghost' disabled={loading} onClick={() => onOpenChange(false)}>
						Cancel
					</Button>
					<Button variant='destructive' loading={loading} disabled={!reason} onClick={handleSubmit}>
						Report
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
