import { useSnackbar } from '../lib/snackbar';
import { useBlockUser } from '../lib/useSupabase';
import { errorMessage } from '../lib/contentFilter';

import { ConfirmDialog } from './ui/confirm-dialog';

export interface BlockUserDialogProps {
	open: boolean;
	onOpenChange: (open: boolean) => void;
	userId: string;
	name: string;
	onBlocked?: () => void;
}

/** Confirms a one-way block: you stop seeing them, they aren't told. */
export default function BlockUserDialog({ open, onOpenChange, userId, name, onBlocked }: BlockUserDialogProps) {
	const { enqueueSnackbar } = useSnackbar();
	const blockUser = useBlockUser();

	const handleBlock = async () => {
		try {
			await blockUser.mutateAsync(userId);
		} catch (err) {
			enqueueSnackbar(`Unable to block ${name}. ${errorMessage(err)}`, { variant: 'error' });
			return;
		}
		onOpenChange(false);
		enqueueSnackbar(`You blocked ${name}. You can unblock them in Account settings.`, { variant: 'success' });
		onBlocked?.();
	};

	return (
		<ConfirmDialog
			open={open}
			onOpenChange={onOpenChange}
			title={`Block ${name}?`}
			description={
				<>
					You won’t see their profile, lists, items or activity, and they can’t invite you to groups. They won’t be told. You’ll both stay in any groups you share. You
					can unblock them anytime in Account settings.
				</>
			}
			confirmText='Block'
			destructive
			loading={blockUser.isLoading}
			onConfirm={handleBlock}
		/>
	);
}
