import * as React from 'react';

import { Link, useNavigate, useSearchParams } from 'react-router-dom';

import { supabase, useSupabase } from '../lib/useSupabase';
import { useSnackbar } from '../lib/snackbar';

import { Lock } from 'lucide-react';

import { Button } from '../components/ui/button';
import { FormField } from '../components/ui/form-field';
import { Input } from '../components/ui/input';

var randomImage = Math.floor(Math.random() * 10) + 1;

export default function UpdatePassword() {
	const { enqueueSnackbar } = useSnackbar();

	const [password, setPassword] = React.useState('');

	let navigate = useNavigate();
	const { user } = useSupabase();
	const [searchParams] = useSearchParams();
	const tokenHash = searchParams.get('token_hash');
	const [linkError, setLinkError] = React.useState('');
	const verifying = React.useRef(false);

	// The reset email links straight to /recover?token_hash=...&type=recovery. This works from the
	// website and, through universal/app links, from the app: nothing is stored on the device that
	// requested the reset, so it doesn't matter which one opens the link.
	React.useEffect(() => {
		if (!tokenHash || verifying.current) return;
		verifying.current = true;

		supabase.auth.verifyOtp({ token_hash: tokenHash, type: 'recovery' }).then(({ error }) => {
			if (error) {
				// stay on this URL so the message below can show
				setLinkError(error.message);
				return;
			}
			// drop the single-use token from the address bar and history
			navigate('/recover', { replace: true });
		});
	}, [tokenHash, navigate]);

	const handleSubmit = async () => {
		const { error } = await supabase.auth.updateUser({
			password: password,
		});

		if (error) {
			console.log(error);
			enqueueSnackbar(error.message, {
				variant: 'error',
			});
		} else {
			navigate('/gift');
		}
	};

	return (
		<div className='flex min-h-dvh'>
			{/* Hero image side */}
			<div className='relative hidden sm:block sm:w-1/3 md:w-7/12'>
				<div className='absolute inset-0 bg-cover bg-center' style={{ backgroundImage: 'url(/images/signin/' + randomImage + '.jpg)' }} />
				<div className='absolute inset-0 bg-gradient-to-tr from-primary/50 via-primary/10 to-transparent' />
			</div>

			{/* Form side */}
			<div className='flex w-full flex-col items-center bg-card px-6 py-16 sm:w-2/3 md:w-5/12'>
				<span className='flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground'>
					<Lock className='size-5' />
				</span>
				<h1 className='mt-3 text-2xl font-semibold tracking-tight'>Set a New Password</h1>

				{!user && (
					<div className='mt-6 flex w-full max-w-sm flex-col gap-4 text-center text-sm text-muted-foreground'>
						{linkError ? (
							<>
								<p>This reset link is invalid or has expired ({linkError}).</p>
								<Link to='/signin' className='text-primary underline-offset-4 hover:underline'>
									Back to sign in to request a new one
								</Link>
							</>
						) : (
							<p>Checking your reset link…</p>
						)}
					</div>
				)}

				<div className='mt-6 flex w-full max-w-sm flex-col gap-4' hidden={!user}>
					<FormField label='Password' required htmlFor='password'>
						<Input id='password' name='password' type='password' autoComplete='new-password' required value={password} onChange={(e) => setPassword(e.target.value)} />
					</FormField>

					<Button className='w-full' onClick={() => handleSubmit()} disabled={password.length < 8}>
						Reset Password
					</Button>
				</div>
			</div>
		</div>
	);
}
