import * as React from 'react';

import { Link, useSearchParams } from 'react-router-dom';

import { canUseApple, signInWithApple, signInWithGoogle, useSupabase, validateEmail } from '../lib/useSupabase';
import { useSnackbar } from '../lib/snackbar';
import { safeRedirect } from '../lib/utils';
import { CURRENT_TERMS_VERSION } from '../lib/terms';
import { canUseGoogle } from '../lib/platform';

import { Lock, Sparkles } from 'lucide-react';
import { getPendingImportId, setPendingImportUser } from '../lib/demo/flag';

import { AppleIcon, GoogleIcon } from '../components/SvgIcons';
import { Button } from '../components/ui/button';
import { FormField } from '../components/ui/form-field';
import { Input } from '../components/ui/input';
import { LabeledCheckbox } from '../components/ui/checkbox';
import { Stepper } from '../components/ui/stepper';

var randomImage = Math.floor(Math.random() * 10) + 1;

const steps = ['Account', 'Profile', 'Confirm'];

export default function SignUp() {
	const { client, setUser } = useSupabase();
	const { enqueueSnackbar } = useSnackbar();
	const socialError = (error: Error) => enqueueSnackbar(error.message, { variant: 'error' });
	const buttonRef = React.useRef<HTMLButtonElement>(null);
	let [searchParams] = useSearchParams();

	const redirectTo = searchParams.get('redirectTo');

	const [activeStep, setActiveStep] = React.useState(0);
	const [canProceed, setCanProceed] = React.useState(false);

	const [firstName, setFirstName] = React.useState('');
	const [lastName, setLastName] = React.useState('');
	const [email, setEmail] = React.useState('');
	const [password, setPassword] = React.useState('');
	const [agreed, setAgreed] = React.useState(false);

	// Came from the demo with "Create free account": what they made there is waiting (DemoImportGate)
	const [fromDemo, setFromDemo] = React.useState(() => searchParams.get('demo') === '1' && !!getPendingImportId());
	React.useEffect(() => {
		if (!fromDemo) return;
		let active = true;
		(async () => {
			const { loadPendingImport } = await import('../lib/demo/session');
			const record = await loadPendingImport();
			if (!active) return;
			if (!record) return setFromDemo(false);
			// the name they gave the demo account, if they changed it
			const { changedName } = await import('../lib/demo/importer');
			const name = changedName(record);
			if (active && name) {
				setFirstName((current) => current || name.first_name);
				setLastName((current) => current || name.last_name);
			}
		})().catch(() => undefined);
		return () => {
			active = false;
		};
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);
	const backToDemo = () => import('../lib/demo/session').then((session) => session.resumeDemo());

	const handleSubmit = async () => {
		const { error, data } = await client.auth.signUp({
			email: email.trim(),
			password: password,
			options: {
				data: {
					email: email.trim(),
					first_name: firstName.trim(),
					last_name: lastName.trim(),
					// copied to profiles by handle_new_user, so the TermsGate doesn't ask again
					terms_version: CURRENT_TERMS_VERSION,
				},
			},
		});

		// the demo waiting for this account is offered to it alone (DemoImportGate), before it signs in
		if (data.user && fromDemo) setPendingImportUser(data.user.id);

		if (data.user && setUser) {
			setUser(data.user);
		}

		if (error) {
			console.error(error);
			// the word filter on profiles surfaces from GoTrue as a generic database error
			enqueueSnackbar(error.message.includes('Database error saving new user') ? 'Unable to create your account. If your name includes language that isn’t allowed in Giftamizer, please change it and try again.' : error.message, {
				variant: 'error',
			});
		}
	};

	React.useEffect(() => {
		switch (activeStep) {
			case 0:
				setCanProceed(validateEmail(email.trim()) && password.length > 8);
				break;
			case 1:
				setCanProceed(firstName.trim().length > 0 && lastName.trim().length > 0);
				break;
			case 2:
				setCanProceed(agreed);
				break;
			default:
				setCanProceed(false);
				break;
		}
	}, [activeStep, firstName, lastName, email, password, agreed]);

	const enterAdvances = (e: React.KeyboardEvent) => {
		if (e.key === 'Enter' && buttonRef.current) buttonRef.current.click();
	};

	return (
		<div className='flex min-h-dvh'>
			{/* Hero image side */}
			<div className='relative hidden sm:block sm:w-1/3 md:w-7/12'>
				<div className='absolute inset-0 bg-cover bg-center' style={{ backgroundImage: 'url(/images/signin/' + randomImage + '.jpg)' }} />
				<div className='absolute inset-0 bg-gradient-to-tr from-primary/50 via-primary/10 to-transparent' />
			</div>

			{/* Form side */}
			<div className='flex w-full flex-col items-center bg-card px-6 py-12 sm:w-2/3 md:w-5/12'>
				<span className='flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground'>
					<Lock className='size-5' />
				</span>
				<h1 className='mt-3 text-center text-2xl font-semibold tracking-tight'>Create your Giftamizer Account</h1>

				{fromDemo && (
					<div className='mt-4 flex w-full max-w-sm items-start gap-2.5 rounded-lg border border-primary/25 bg-primary/5 p-3 text-sm'>
						<Sparkles className='mt-0.5 size-4 shrink-0 text-primary' aria-hidden />
						<div className='flex flex-col gap-1'>
							<p>Everything you added in the demo comes with you.</p>
							<button type='button' onClick={backToDemo} className='w-fit cursor-pointer text-primary underline-offset-4 hover:underline'>
								Back to the demo
							</button>
						</div>
					</div>
				)}

				<div className='mt-4 flex w-full max-w-sm flex-col gap-4'>
					<div className='flex justify-center gap-3'>
						<button
							type='button'
							onClick={() => signInWithGoogle(safeRedirect(redirectTo)).catch(socialError)}
							disabled={!canUseGoogle}
							className='flex size-11 cursor-pointer items-center justify-center rounded-full border border-border transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50 disabled:pointer-events-none'
						>
							<GoogleIcon className='size-6' style={!canUseGoogle ? { opacity: 0.15 } : undefined} />
						</button>
						{canUseApple && (
							<button
								type='button'
								aria-label='Sign in with Apple'
								onClick={() => signInWithApple().catch(socialError)}
								className='flex size-11 cursor-pointer items-center justify-center rounded-full border border-border transition-colors outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50'
							>
								<AppleIcon className='size-6' />
							</button>
						)}
					</div>

					<Stepper steps={steps} activeStep={activeStep} className='my-2' />

					{activeStep === 0 && (
						<>
							<FormField label='Email Address' required htmlFor='email'>
								<Input id='email' name='email' autoComplete='email' autoFocus required value={email} onChange={(e) => setEmail(e.target.value)} onKeyDown={enterAdvances} />
							</FormField>
							<FormField label='Password' required htmlFor='password'>
								<Input id='password' name='password' type='password' autoComplete='password' required value={password} onChange={(e) => setPassword(e.target.value)} onKeyDown={enterAdvances} />
							</FormField>
						</>
					)}
					{activeStep === 1 && (
						<>
							<FormField label='First Name' required htmlFor='fname'>
								<Input id='fname' name='fname' autoComplete='fname' autoFocus required value={firstName} onChange={(e) => setFirstName(e.target.value)} onKeyDown={enterAdvances} />
							</FormField>
							<FormField label='Last Name' required htmlFor='lname'>
								<Input id='lname' name='lname' autoComplete='lname' required value={lastName} onChange={(e) => setLastName(e.target.value)} onKeyDown={enterAdvances} />
							</FormField>
						</>
					)}
					{activeStep === 2 && (
						<>
							<FormField label='Email Address' required>
								<Input value={email} disabled />
							</FormField>
							<FormField label='First Name'>
								<Input value={firstName} disabled />
							</FormField>
							<FormField label='Last Name'>
								<Input value={lastName} disabled />
							</FormField>
							<LabeledCheckbox
								checked={agreed}
								onCheckedChange={(checked) => setAgreed(checked === true)}
								label={
									<>
										I agree to the{' '}
										<Link to='/terms' className='text-primary underline-offset-4 hover:underline'>
											Terms &amp; Conditions
										</Link>
										, including no objectionable or abusive content
									</>
								}
							/>
						</>
					)}

					<div className='flex items-center justify-between pt-2'>
						<Button variant='ghost' disabled={activeStep === 0} onClick={() => setActiveStep(activeStep - 1)}>
							Back
						</Button>
						<Button onClick={() => (activeStep === 2 ? handleSubmit() : setActiveStep(activeStep + 1))} disabled={!canProceed} ref={buttonRef}>
							{activeStep === 2 ? 'Create Account' : 'Continue'}
						</Button>
					</div>

					<Link to={`/signin${window.location.search}${window.location.hash}`} className='text-sm text-primary underline-offset-4 hover:underline'>
						Already have an account? Login
					</Link>
				</div>

				<p className='mt-auto max-w-md pt-8 text-xs text-muted-foreground'>
					By clicking continue you agree to our{' '}
					<Link to='/terms' className='underline underline-offset-4 hover:text-foreground'>
						Terms of Service
					</Link>{' '}
					and you acknowledge you have read our{' '}
					<Link to='/policy' className='underline underline-offset-4 hover:text-foreground'>
						Privacy Policy
					</Link>
					. You also consent to receive marketing emails and/or emails relating to your account activity. If you choose not to consent disable email notifications in your user profile.
				</p>
			</div>
		</div>
	);
}
