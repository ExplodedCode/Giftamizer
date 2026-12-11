import * as React from 'react';
import { Link } from 'react-router-dom';

import { useSnackbar } from '../lib/snackbar';
import { useAcceptTerms, useGetProfile, useSupabase } from '../lib/useSupabase';
import { CURRENT_TERMS_VERSION } from '../lib/terms';
import { errorMessage } from '../lib/contentFilter';

import { Button } from './ui/button';
import { LabeledCheckbox } from './ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';

/**
 * Everyone must agree to the current Terms before using the app: existing
 * accounts, Google and Apple sign-ins (which skip the sign-up form), and
 * everyone again whenever CURRENT_TERMS_VERSION goes up.
 */
export default function TermsGate() {
	const { client } = useSupabase();
	const { enqueueSnackbar } = useSnackbar();
	const { data: profile } = useGetProfile();
	const acceptTerms = useAcceptTerms();

	const [agreed, setAgreed] = React.useState(false);

	const open = !!profile && (profile.terms_version ?? 0) < CURRENT_TERMS_VERSION;

	const handleAccept = () =>
		acceptTerms.mutateAsync(CURRENT_TERMS_VERSION).catch((err) => enqueueSnackbar(`Unable to save. ${errorMessage(err)}`, { variant: 'error' }));

	return (
		<Dialog open={open}>
			<DialogContent size='sm' dismissible={false} hideCloseButton>
				<DialogHeader>
					<DialogTitle>Our Terms</DialogTitle>
					<DialogDescription>Giftamizer is for sharing wish lists with family and friends. To keep it a friendly place, please agree to our Terms before you continue.</DialogDescription>
				</DialogHeader>

				<ul className='list-disc space-y-1.5 pl-5 text-sm text-muted-foreground'>
					<li>There is no tolerance for objectionable or abusive content, or for abusive users.</li>
					<li>You can report anything that shouldn’t be here, and block anyone you don’t want to see.</li>
					<li>We review reports within 24 hours, remove content that breaks the rules, and remove the people who posted it.</li>
				</ul>

				<LabeledCheckbox
					checked={agreed}
					onCheckedChange={(checked) => setAgreed(checked === true)}
					disabled={acceptTerms.isLoading}
					label={
						<>
							I agree to the{' '}
							<Link to='/terms' className='text-primary underline-offset-4 hover:underline'>
								Terms &amp; Conditions
							</Link>{' '}
							and{' '}
							<Link to='/policy' className='text-primary underline-offset-4 hover:underline'>
								Privacy Policy
							</Link>
						</>
					}
				/>

				<DialogFooter>
					<Button variant='ghost' disabled={acceptTerms.isLoading} onClick={() => client.auth.signOut()}>
						Sign out
					</Button>
					<Button disabled={!agreed} loading={acceptTerms.isLoading} onClick={handleAccept}>
						Continue
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
