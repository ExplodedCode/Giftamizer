import * as React from 'react';
import { useQueryClient } from '@tanstack/react-query';
import ReactGA from 'react-ga4';
import type { User } from '@supabase/supabase-js';
import { Sparkles } from 'lucide-react';

import { useGetProfile, useSupabase } from '../lib/useSupabase';
import { CURRENT_TERMS_VERSION } from '../lib/terms';
import { useSnackbar } from '../lib/snackbar';
import { getPendingImportId, getPendingImportUser, isDemoClient, setDemoImportHold } from '../lib/demo/flag';
import type { ImportPlan, ImportSummary } from '../lib/demo/importer';

import { Button } from './ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from './ui/dialog';

/** Leeway between this device's clock (when the demo was kept) and the server's (when the account was made). */
const CLOCK_SKEW_MS = 10 * 60 * 1000;
/** A brand-new Google or Apple account signs in as it's created; an existing one signing in now was made earlier. */
const FRESH_SIGN_IN_MS = 2 * 60 * 1000;

/**
 * Whether this account was made for the waiting demo. The sign-up form records the account it made;
 * a Google or Apple sign-up can't, so then the account must have been created by this very sign-in
 * (both server times), and not before the demo was kept.
 */
function isAccountForDemo(user: User, pendingAt: number): boolean {
	const forUser = getPendingImportUser();
	if (forUser) return forUser === user.id;
	const created = Date.parse(user.created_at);
	const signedIn = user.last_sign_in_at ? Date.parse(user.last_sign_in_at) : NaN;
	return Math.abs(signedIn - created) <= FRESH_SIGN_IN_MS && created >= pendingAt - CLOCK_SKEW_MS;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

function describe(summary: ImportSummary): string[] {
	return [
		summary.items ? plural(summary.items, 'item', 'items') : null,
		summary.lists ? plural(summary.lists, 'list', 'lists') : null,
		summary.groups ? plural(summary.groups, 'group', 'groups') : null,
		summary.profile ? 'your profile & settings' : null,
	].filter((line): line is string => line !== null);
}

/**
 * After someone chose "Create free account" in the demo, offers to bring what they made into the
 * new account, once. Only for an account created after that choice, never an existing one.
 */
export default function DemoImportGate() {
	const { client, user } = useSupabase();
	const { data: profile } = useGetProfile();
	const queryClient = useQueryClient();
	const { enqueueSnackbar } = useSnackbar();

	const [pending, setPending] = React.useState<{ plan: ImportPlan; summary: ImportSummary } | null>(null);
	const [working, setWorking] = React.useState(false);
	const [failures, setFailures] = React.useState<string[]>([]);

	React.useEffect(() => {
		// never into the demo account itself (a demo can run while another waits for its account)
		if (!user || isDemoClient(client)) return;
		if (!getPendingImportId()) return setDemoImportHold(false);
		let active = true;
		(async () => {
			const { loadPendingImport, discardPendingImport } = await import('../lib/demo/session');
			const record = await loadPendingImport();
			if (!active) return;
			// nothing to offer: the welcome dialog can open
			if (!record?.pendingImport) return setDemoImportHold(false);
			// an existing account signing in keeps its own data; the demo waits for a new one (or expires)
			if (!isAccountForDemo(user, record.pendingImport.at)) return setDemoImportHold(false);

			const { planImport, summarizeImport, isEmptyImport } = await import('../lib/demo/importer');
			const plan = planImport(record);
			const summary = summarizeImport(plan);
			if (isEmptyImport(summary)) {
				await discardPendingImport();
				setDemoImportHold(false);
				return;
			}
			if (active) setPending({ plan, summary });
		})().catch((error) => {
			console.error('[demo] could not check for a demo to import', error);
			setDemoImportHold(false);
		});
		return () => {
			active = false;
		};
	}, [client, user]);

	// after the Terms (TermsGate) for sign-ins that skipped the sign-up form
	const open = !!pending && !!profile && (profile.terms_version ?? 0) >= CURRENT_TERMS_VERSION;

	const finish = async () => {
		const { discardPendingImport } = await import('../lib/demo/session');
		await discardPendingImport();
		setPending(null);
		setDemoImportHold(false);
	};

	const handleImport = async () => {
		if (!pending) return;
		setWorking(true);
		try {
			const { runImport } = await import('../lib/demo/importer');
			const problems = await runImport(client, user.id, pending.plan);
			queryClient.invalidateQueries();
			if (problems.length > 0) {
				setFailures(problems);
				return;
			}
			ReactGA.event({ category: 'demo', action: 'Import Demo' });
			enqueueSnackbar('Everything from the demo is in your account.', { variant: 'success' });
			await finish();
		} catch (error) {
			console.error('[demo] import failed', error);
			setFailures([error instanceof Error ? error.message : String(error)]);
		} finally {
			setWorking(false);
		}
	};

	const handleSkip = async () => {
		ReactGA.event({ category: 'demo', action: failures.length > 0 ? 'Import Demo Partly' : 'Skip Demo Import' });
		await finish();
	};

	const lines = pending ? describe(pending.summary) : [];

	return (
		<Dialog open={open}>
			<DialogContent size='sm' dismissible={false} hideCloseButton>
				<DialogHeader>
					<span className='mb-1 flex size-11 items-center justify-center rounded-full bg-primary/10 text-primary'>
						<Sparkles className='size-5' />
					</span>
					<DialogTitle>{failures.length > 0 ? 'Some things didn’t come over' : 'Bring over what you made in the demo?'}</DialogTitle>
					<DialogDescription>
						{failures.length > 0
							? 'Everything else is in your account. You can try these again, or carry on without them.'
							: 'Only what you added or changed comes along. The sample family, their gifts and your claims stay in the demo.'}
					</DialogDescription>
				</DialogHeader>

				{failures.length > 0 ? (
					<ul className='max-h-48 list-disc space-y-1 overflow-y-auto pl-5 text-sm text-muted-foreground'>
						{failures.map((failure, i) => (
							<li key={i}>{failure}</li>
						))}
					</ul>
				) : (
					<ul className='list-disc space-y-1 pl-5 text-sm'>
						{lines.map((line) => (
							<li key={line}>{line.charAt(0).toUpperCase() + line.slice(1)}</li>
						))}
					</ul>
				)}

				<DialogFooter>
					<Button variant='ghost' disabled={working} onClick={handleSkip}>
						{failures.length > 0 ? 'Carry on' : 'Start fresh'}
					</Button>
					<Button loading={working} onClick={handleImport}>
						{failures.length > 0 ? 'Try again' : 'Add to my account'}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
