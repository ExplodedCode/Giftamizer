import React from 'react';
import { useOnline } from '../lib/connectivity';
import { useNavigate, useLocation } from 'react-router-dom';

import { useCreateGroup } from '../lib/useSupabase';
import { useSnackbar } from '../lib/snackbar';

import { Plus, UserPlus } from 'lucide-react';

import ImageCropper from './ImageCropper';

import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { FormField } from './ui/form-field';
import { Input } from './ui/input';
import { errorMessage } from '../lib/contentFilter';

export default function GroupCreate() {
	const { enqueueSnackbar } = useSnackbar();
	const navigate = useNavigate();
	const location = useLocation();

	const open = location.hash === '#new-group';
	const online = useOnline();

	const [name, setName] = React.useState('');
	const [image, setImage] = React.useState<string | undefined>();

	const createGroup = useCreateGroup();
	const handleCreate = async () => {
		createGroup
			.mutateAsync({ name: name.trim(), invite_link: true, image: image })
			.then(() => {
				handleClose();
			})
			.catch((err) => {
				enqueueSnackbar(`Unable to create group! ${errorMessage(err)}`, { variant: 'error' });
			});
	};

	const handleClose = async () => {
		setName('');
		navigate('#'); // close dialog
	};

	return (
		<>
			<button
				type='button'
				aria-label='Create group'
				disabled={!online}
				onClick={() => navigate('#new-group')}
				className='fixed right-[max(0.5rem,var(--sar))] bottom-[calc(5rem+var(--sab))] z-30 flex size-14 cursor-pointer items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg disabled:pointer-events-none disabled:opacity-40 transition-all outline-none hover:bg-primary-hover hover:shadow-xl focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-95 md:right-4 md:bottom-4'
			>
				<UserPlus className='size-6' />
			</button>

			<Dialog
				open={open}
				onOpenChange={(next) => {
					if (!next) handleClose();
				}}
			>
				<DialogContent fullScreenOnMobile>
					<DialogHeader>
						<DialogTitle>Create Group</DialogTitle>
						<DialogDescription>Share your gift lists with your friends and family.</DialogDescription>
					</DialogHeader>

					<div className='flex flex-col gap-4'>
						<div className='flex justify-center'>
							<ImageCropper value={image} onChange={setImage} aspectRatio={1} />
						</div>

						<FormField label='Group Name' required>
							<Input required value={name} onChange={(e) => setName(e.target.value)} />
						</FormField>

						<div className='flex justify-end gap-2'>
							<Button variant='ghost' onClick={handleClose}>
								Cancel
							</Button>

							<Button requiresOnline onClick={handleCreate} loading={createGroup.isLoading} disabled={name.trim().length <= 0}>
								Create
								<Plus />
							</Button>
						</div>
					</div>
				</DialogContent>
			</Dialog>
		</>
	);
}
