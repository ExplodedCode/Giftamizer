import * as React from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import ReactGA from 'react-ga4';

import { Archive, ArrowLeft, ArrowRight, Check, ClipboardList, Gift, Info, PartyPopper, ShoppingCart, Sparkles, Trash2, TriangleAlert, Users } from 'lucide-react';

import { useChecklist, useGetItems, useGetLists, useGetProfile, useGetTour, useSupabase, useUpdateAvatar, useUpdateProfileFeatures, useUpdateTour, type ProfileFeatures } from '../../lib/useSupabase';
import { useSnackbar } from '../../lib/snackbar';
import { cn } from '../../lib/utils';

import ImageCropper from '../ImageCropper';
import { GiftIcon } from '../SvgIcons';
import { ThemePicker } from '../theme/ThemePicker';
import { Button } from '../ui/button';
import { Chip } from '../ui/chip';
import { Collapse } from '../ui/collapse';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '../ui/dialog';
import { Switch } from '../ui/switch';

import { Confetti } from './Confetti';
import { FEATURE_COPY } from './copy';
import { CURRENT_TERMS_VERSION } from '../../lib/terms';
import { errorMessage } from '../../lib/contentFilter';
import { useDemo } from '../../lib/demo/DemoContext';
import { getDemoImportHold, isDemoClient, subscribeDemoImportHold } from '../../lib/demo/flag';

const STEPS = ['welcome', 'profile', 'sharing', 'tidy', 'done'] as const;
const LAST_STEP = STEPS.length - 1;
/** Leaving this step saves everything. */
const SAVE_STEP = STEPS.indexOf('tidy');

const HOW_IT_WORKS = [
	{ icon: Gift, title: 'Add gift ideas', description: 'Make a wish list of things you’d love.' },
	{ icon: Users, title: 'Join a group', description: 'Share it with family and friends.' },
	{ icon: ShoppingCart, title: 'Claim gifts', description: 'Mark what you’re buying so nobody doubles up.' },
];

/**
 * One-time welcome + setup, shown to everyone whose `tour.welcome` isn't set
 * (new accounts, existing accounts once, and anyone who picks "Replay welcome"
 * in Settings). Choices are prefilled from the profile and only saved when the
 * user leaves the Archive & Trash step, so skipping never changes anything
 * except the theme, which applies live.
 */
export default function WelcomeDialog() {
	const location = useLocation();
	const navigate = useNavigate();
	const { enqueueSnackbar } = useSnackbar();
	const { client } = useSupabase();

	const { data: tour } = useGetTour();
	const { data: profile } = useGetProfile();
	const { data: items } = useGetItems();
	const { data: lists } = useGetLists();
	const checklist = useChecklist();

	const updateTour = useUpdateTour();
	const updateFeatures = useUpdateProfileFeatures();
	const updateAvatar = useUpdateAvatar();

	// Not over Settings: its form reads the profile once, and would later save stale switches back.
	// waits for the TermsGate, so the two dialogs never stack
	// and for DemoImportGate, which may bring over a finished welcome from the demo
	const importHold = React.useSyncExternalStore(subscribeDemoImportHold, getDemoImportHold) && !isDemoClient(client);
	const eligible =
		!!tour && !!profile && (profile.terms_version ?? 0) >= CURRENT_TERMS_VERSION && !tour.welcome && !location.pathname.startsWith('/account') && !importHold;

	const [open, setOpen] = React.useState(false);
	// Set when the user closes it. `tour.welcome` is saved in the background, and until that lands the
	// dialog still looks eligible - without this it would pop straight back open after Skip.
	const [dismissed, setDismissed] = React.useState(false);
	// Any change to the saved flag (the Skip/Finish save landing, or "Replay welcome" setting it back to
	// false) ends the guard, so a replay can reopen the dialog.
	React.useEffect(() => {
		setDismissed(false);
	}, [tour?.welcome]);
	const [step, setStep] = React.useState(0);
	const [direction, setDirection] = React.useState<'forward' | 'back'>('forward');
	const [saving, setSaving] = React.useState(false);

	// Snapshotted when the dialog opens, so nothing shifts mid-flow once we start saving.
	const [returning, setReturning] = React.useState(false);
	const [photo, setPhoto] = React.useState<string | undefined>();
	const [enableLists, setEnableLists] = React.useState(false);
	const [enableArchive, setEnableArchive] = React.useState(false);
	const [enableTrash, setEnableTrash] = React.useState(true);

	// Open once the page underneath has no dialog of its own (e.g. a #group-settings deep link).
	React.useEffect(() => {
		if (!open && !dismissed && eligible && location.hash === '' && profile && tour) {
			// Returning = has onboarding history. Anyone who used the app since the old tour existed has tour
			// keys; brand-new accounts (and the dev seed's test users, who start out with items) have none.
			const isReturning = Object.keys(tour).length > 0;
			setReturning(isReturning);
			setPhoto(profile.image);
			setEnableLists(profile.enable_lists);
			setEnableArchive(profile.enable_archive);
			// Trash is the safety net we recommend - on by default for brand-new accounts.
			setEnableTrash(isReturning ? profile.enable_trash : true);
			setStep(0);
			setOpen(true);
		}
	}, [open, dismissed, eligible, location.hash, profile, tour, items]);

	if (!profile) return null;

	const firstName = profile.first_name?.trim() || 'there';
	const photoChanged = !!photo?.startsWith('data:');
	const trashedCount = items?.filter((i) => i.deleted).length ?? 0;
	const archivedCount = items?.filter((i) => i.archived && !i.deleted).length ?? 0;
	const hasItems = !!items?.some((i) => !i.deleted && !i.shopping_item);

	// Would the checklist have anything left to do after these choices? If not, don't show it at all.
	const checklistDoneAfterSave = (() => {
		if (checklist.isLoading) return false;
		const listsShared = !!lists?.some((l) => (l.groups?.length ?? 0) > 0);
		return (
			checklist.steps.every((s) => {
				if (s.id === 'photo') return s.done || photoChanged;
				if (s.id === 'list') return !enableLists || s.done;
				return s.done;
			}) &&
			(!enableLists || listsShared)
		);
	})();

	const goTo = (next: number) => {
		setDirection(next > step ? 'forward' : 'back');
		setStep(next);
	};

	const close = () => {
		setDismissed(true);
		setOpen(false);
	};

	const handleSkip = () => {
		ReactGA.event({ category: 'onboarding', action: 'Welcome Skipped', label: STEPS[step] });
		updateTour.mutateAsync({ welcome: true, ...(checklist.allDone && !checklist.isLoading ? { checklist_hidden: true } : {}) }).catch((err) => {
			enqueueSnackbar(`Unable to save. ${errorMessage(err)}`, { variant: 'error' });
		});
		close();
	};

	const handleSave = async () => {
		setSaving(true);
		try {
			if (photoChanged && photo) await updateAvatar.mutateAsync(photo);

			const changes: ProfileFeatures = {};
			if (enableLists !== profile.enable_lists) changes.enable_lists = enableLists;
			if (enableArchive !== profile.enable_archive) changes.enable_archive = enableArchive;
			if (enableTrash !== profile.enable_trash) changes.enable_trash = enableTrash;
			if (Object.keys(changes).length > 0) await updateFeatures.mutateAsync(changes);

			await updateTour.mutateAsync({ welcome: true, ...(checklistDoneAfterSave ? { checklist_hidden: true } : {}) });

			ReactGA.event({ category: 'onboarding', action: 'Welcome Completed' });
			goTo(LAST_STEP);
		} catch (err: any) {
			enqueueSnackbar(`Unable to save your settings. ${errorMessage(err)}`, { variant: 'error' });
		} finally {
			setSaving(false);
		}
	};

	const handleNext = () => {
		if (step === SAVE_STEP) handleSave();
		else goTo(step + 1);
	};

	const isLast = step === LAST_STEP;

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				// only the final step can be dismissed (Esc / outside click / X) - everything is saved by then
				if (!next && isLast) close();
			}}
		>
			<DialogContent size='lg' fullScreenOnMobile dismissible={isLast} hideCloseButton={!isLast} className='gap-0 overflow-x-hidden p-0'>
				<div
					key={step}
					className={cn('flex flex-1 flex-col px-6 pt-8 pb-6 duration-300 animate-in fade-in sm:px-10', direction === 'forward' ? 'slide-in-from-right-4' : 'slide-in-from-left-4')}
				>
					{STEPS[step] === 'welcome' && <WelcomeStep firstName={firstName} returning={returning} />}
					{STEPS[step] === 'profile' && <ProfileStep photo={photo} setPhoto={setPhoto} />}
					{STEPS[step] === 'sharing' && <SharingStep enableLists={enableLists} setEnableLists={setEnableLists} wasEnabled={profile.enable_lists} hasItems={hasItems} />}
					{STEPS[step] === 'tidy' && (
						<TidyStep
							enableArchive={enableArchive}
							setEnableArchive={setEnableArchive}
							enableTrash={enableTrash}
							setEnableTrash={setEnableTrash}
							archivedLost={profile.enable_archive && !enableArchive ? archivedCount : 0}
							trashedLost={profile.enable_trash && !enableTrash ? trashedCount : 0}
						/>
					)}
					{STEPS[step] === 'done' && (
						<DoneStep enableLists={enableLists} enableArchive={enableArchive} enableTrash={enableTrash} photoAdded={photoChanged} checklistHidden={!!tour?.checklist_hidden} />
					)}
				</div>

				<div className='flex items-center gap-3 border-t border-border px-6 py-4 sm:px-10'>
					<div className='flex flex-1 justify-start'>
						{!isLast && (
							<Button variant='ghost' size='sm' className='text-muted-foreground' onClick={handleSkip} disabled={saving}>
								Skip for now
							</Button>
						)}
					</div>

					<div className='hidden items-center gap-1.5 sm:flex' aria-hidden>
						{STEPS.map((s, i) => (
							<span key={s} className={cn('h-1.5 rounded-full transition-all duration-300', i === step ? 'w-6 bg-primary' : i < step ? 'w-1.5 bg-primary/50' : 'w-1.5 bg-border')} />
						))}
					</div>

					<div className='flex flex-1 items-center justify-end gap-2'>
						{step > 0 && !isLast && (
							<Button variant='ghost' size='icon' aria-label='Back' onClick={() => goTo(step - 1)} disabled={saving}>
								<ArrowLeft />
							</Button>
						)}

						{!isLast && (
							<Button onClick={handleNext} loading={saving}>
								{step === 0 ? 'Get started' : step === SAVE_STEP ? 'Save & continue' : 'Continue'}
								<ArrowRight />
							</Button>
						)}

						{isLast &&
							(!hasItems && !tour?.checklist_hidden ? (
								<>
									<Button variant='ghost' onClick={close}>
										Explore on my own
									</Button>
									<Button
										onClick={() => {
											close();
											navigate('/items#create-item');
										}}
									>
										<Gift />
										Add my first gift idea
									</Button>
								</>
							) : (
								<Button onClick={close}>Done</Button>
							))}
					</div>
				</div>
			</DialogContent>
		</Dialog>
	);
}

//#region Steps

function StepHeader({ title, description, className }: { title: React.ReactNode; description: React.ReactNode; className?: string }) {
	return (
		<div className={cn('mb-6 flex flex-col gap-2 text-center', className)}>
			<DialogTitle className='text-2xl leading-tight font-bold tracking-tight'>{title}</DialogTitle>
			<DialogDescription className='mx-auto max-w-md text-base'>{description}</DialogDescription>
		</div>
	);
}

function WelcomeStep({ firstName, returning }: { firstName: string; returning: boolean }) {
	const { isDemo } = useDemo();

	return (
		<div className='flex flex-col items-center text-center'>
			<div className='relative mb-6 flex size-28 items-center justify-center rounded-full bg-gradient-to-br from-primary/20 to-primary/5'>
				<GiftIcon className='size-14 text-primary' />
				<Sparkles className='absolute -top-1 right-0 size-6 animate-pulse text-festive' />
				<Sparkles className='absolute bottom-2 -left-2 size-4 animate-pulse text-primary [animation-delay:400ms]' />
				<Sparkles className='absolute top-5 -left-3 size-3 animate-pulse text-festive [animation-delay:800ms]' />
			</div>

			<StepHeader
				className='mb-8'
				title={isDemo ? 'Welcome to the Giftamizer demo!' : returning ? `Welcome back, ${firstName}!` : `Welcome to Giftamizer, ${firstName}!`}
				description={
					isDemo
						? 'You’re Jordan, with a sample family and friends to explore. Try anything: nothing is saved unless you create an account.'
						: returning
							? 'We’ve made getting started simpler. Take a minute to check a few settings. Everything here is optional.'
							: 'Let’s get you set up. It takes less than a minute.'
				}
			/>

			<div className='grid w-full gap-3 sm:grid-cols-3'>
				{HOW_IT_WORKS.map((item, i) => (
					<div
						key={item.title}
						className='flex animate-in items-center gap-3 rounded-xl border border-border bg-card p-4 text-left duration-500 fade-in fill-mode-backwards slide-in-from-bottom-2 sm:flex-col sm:text-center'
						style={{ animationDelay: `${150 + i * 120}ms` }}
					>
						<span className='relative flex size-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary'>
							<item.icon className='size-5' />
						</span>
						<div className='flex flex-col gap-0.5'>
							<p className='text-sm font-semibold'>{item.title}</p>
							<p className='text-xs text-muted-foreground'>{item.description}</p>
						</div>
					</div>
				))}
			</div>
		</div>
	);
}

function ProfileStep({ photo, setPhoto }: { photo: string | undefined; setPhoto: (photo: string | undefined) => void }) {
	return (
		<div className='flex flex-col items-center'>
			<StepHeader title='Make it yours' description='Add a photo so your family and friends recognize you, and pick how Giftamizer looks.' />

			<ImageCropper value={photo} onChange={setPhoto} aspectRatio={1} className='size-36 [&_svg]:size-14' />
			<p className='mt-3 text-sm text-muted-foreground'>{photo ? 'Tap your photo to change it' : 'Tap to add a photo (optional)'}</p>

			<div className='mt-8 w-full max-w-sm'>
				<p className='mb-2 text-center text-sm font-medium'>Appearance</p>
				<ThemePicker size='lg' />
			</div>
		</div>
	);
}

function ChoiceCard({
	selected,
	onSelect,
	title,
	description,
	badge,
	illustration,
}: {
	selected: boolean;
	onSelect: () => void;
	title: string;
	description: string;
	badge?: string;
	illustration: React.ReactNode;
}) {
	return (
		<button
			type='button'
			role='radio'
			aria-checked={selected}
			onClick={onSelect}
			className={cn(
				'relative flex cursor-pointer flex-col gap-3 rounded-xl border-2 bg-card p-4 text-left transition-all outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
				selected ? 'border-primary bg-primary/5 shadow-sm' : 'border-border hover:border-primary/40 hover:shadow-sm',
			)}
		>
			<span
				className={cn(
					'absolute top-3 right-3 flex size-6 items-center justify-center rounded-full border-2 transition-colors',
					selected ? 'border-primary bg-primary text-primary-foreground' : 'border-border bg-card',
				)}
			>
				{selected && <Check className='size-3.5' strokeWidth={3} />}
			</span>

			<div className='flex h-28 items-center justify-center rounded-lg bg-muted/60'>{illustration}</div>

			<div className='flex flex-col gap-1'>
				<p className='flex flex-wrap items-center gap-2 font-semibold'>
					{title}
					{badge && (
						<Chip variant='primary' size='sm'>
							{badge}
						</Chip>
					)}
				</p>
				<p className='text-sm text-muted-foreground'>{description}</p>
			</div>
		</button>
	);
}

function MiniTile({ icon, label, tone = 'primary' }: { icon: React.ReactNode; label: string; tone?: 'primary' | 'festive' }) {
	return (
		<span
			className={cn(
				'flex items-center gap-1.5 rounded-lg border bg-card px-2 py-1.5 text-xs font-medium shadow-xs [&_svg]:size-3.5',
				tone === 'primary' ? 'border-primary/30 text-primary' : 'border-festive/40 text-festive',
			)}
		>
			{icon}
			{label}
		</span>
	);
}

function GroupPill({ label }: { label: string }) {
	return (
		<span className='flex items-center gap-1 rounded-full bg-card px-2 py-0.5 text-[11px] font-medium text-muted-foreground shadow-xs ring-1 ring-border [&_svg]:size-3'>
			<Users />
			{label}
		</span>
	);
}

function SharingStep({ enableLists, setEnableLists, wasEnabled, hasItems }: { enableLists: boolean; setEnableLists: (v: boolean) => void; wasEnabled: boolean; hasItems: boolean }) {
	return (
		<div className='flex flex-col'>
			<StepHeader title='Who sees your gift ideas?' description='Choose how your wish list is shared with the groups you join.' />

			<div role='radiogroup' aria-label='Sharing' className='grid gap-3 sm:grid-cols-2'>
				<ChoiceCard
					selected={!enableLists}
					onSelect={() => setEnableLists(false)}
					title={FEATURE_COPY.shareEverything.title}
					description={FEATURE_COPY.shareEverything.description}
					badge='Simplest'
					illustration={
						<div className='flex items-center gap-2'>
							<MiniTile icon={<Gift />} label='My gifts' />
							<ArrowRight className='size-4 text-muted-foreground' />
							<div className='flex flex-col gap-1'>
								<GroupPill label='Family' />
								<GroupPill label='Friends' />
								<GroupPill label='In-laws' />
							</div>
						</div>
					}
				/>
				<ChoiceCard
					selected={enableLists}
					onSelect={() => setEnableLists(true)}
					title={FEATURE_COPY.lists.title}
					description={FEATURE_COPY.lists.description}
					illustration={
						<div className='flex flex-col gap-2'>
							<div className='flex items-center gap-2'>
								<MiniTile icon={<ClipboardList />} label='Holiday list' />
								<ArrowRight className='size-4 text-muted-foreground' />
								<GroupPill label='Family' />
							</div>
							<div className='flex items-center gap-2'>
								<MiniTile icon={<ClipboardList />} label='Birthday list' tone='festive' />
								<ArrowRight className='size-4 text-muted-foreground' />
								<GroupPill label='Friends' />
							</div>
						</div>
					}
				/>
			</div>

			<Collapse in={enableLists && !wasEnabled}>
				<Note tone='info' className='mt-3'>
					With separate lists, an item only shows up in a group once it’s on a list that’s shared with that group. Your checklist will walk you through sharing your first list.
				</Note>
			</Collapse>
			<Collapse in={!enableLists && wasEnabled && hasItems}>
				<Note tone='warning' className='mt-3'>
					All of your items will become visible in every group you’re in.
				</Note>
			</Collapse>

			<p className='mt-4 text-center text-xs text-muted-foreground'>You can switch anytime in Settings.</p>
		</div>
	);
}

function ToggleCard({
	icon,
	title,
	description,
	menuHint,
	recommended,
	checked,
	onCheckedChange,
	warning,
}: {
	icon: React.ReactNode;
	title: string;
	description: string;
	menuHint: string;
	recommended?: boolean;
	checked: boolean;
	onCheckedChange: (checked: boolean) => void;
	warning?: React.ReactNode;
}) {
	const id = React.useId();

	return (
		<div className={cn('rounded-xl border-2 bg-card transition-colors', checked ? 'border-primary bg-primary/5' : 'border-border')}>
			<label htmlFor={id} className='flex cursor-pointer items-start gap-4 p-4'>
				<span
					className={cn(
						'flex size-11 shrink-0 items-center justify-center rounded-xl transition-colors [&_svg]:size-5',
						checked ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
					)}
				>
					{icon}
				</span>
				<span className='flex min-w-0 flex-1 flex-col gap-1'>
					<span className='flex flex-wrap items-center gap-2 font-semibold'>
						{title}
						{recommended && (
							<Chip variant='primary' size='sm'>
								Recommended
							</Chip>
						)}
					</span>
					<span className='text-sm text-muted-foreground'>{description}</span>
					<span className='text-xs text-muted-foreground/80'>{menuHint}</span>
				</span>
				<Switch id={id} checked={checked} onCheckedChange={onCheckedChange} className='mt-1' />
			</label>
			<Collapse in={!!warning}>
				<div className='px-4 pb-4'>
					<Note tone='warning'>{warning}</Note>
				</div>
			</Collapse>
		</div>
	);
}

function TidyStep({
	enableArchive,
	setEnableArchive,
	enableTrash,
	setEnableTrash,
	archivedLost,
	trashedLost,
}: {
	enableArchive: boolean;
	setEnableArchive: (v: boolean) => void;
	enableTrash: boolean;
	setEnableTrash: (v: boolean) => void;
	archivedLost: number;
	trashedLost: number;
}) {
	return (
		<div className='flex flex-col'>
			<StepHeader title='Keep things tidy' description='Two optional extras for items you’re done with. Turn on the ones you want.' />

			<div className='flex flex-col gap-3'>
				<ToggleCard
					icon={<Archive />}
					title={FEATURE_COPY.archive.title}
					description={FEATURE_COPY.archive.description}
					menuHint='Adds Archive to your menu.'
					checked={enableArchive}
					onCheckedChange={setEnableArchive}
					warning={archivedLost > 0 ? `${archivedLost} archived ${archivedLost === 1 ? 'item' : 'items'} will be visible to your groups again.` : undefined}
				/>
				<ToggleCard
					icon={<Trash2 />}
					title={FEATURE_COPY.trash.title}
					description={FEATURE_COPY.trash.description}
					menuHint='Adds Trash to your menu.'
					recommended
					checked={enableTrash}
					onCheckedChange={setEnableTrash}
					warning={trashedLost > 0 ? `${trashedLost} ${trashedLost === 1 ? 'item' : 'items'} in your Trash will be put back in your items.` : undefined}
				/>
			</div>

			<p className='mt-4 text-center text-xs text-muted-foreground'>You can change these anytime in Settings.</p>
		</div>
	);
}

function DoneStep({
	enableLists,
	enableArchive,
	enableTrash,
	photoAdded,
	checklistHidden,
}: {
	enableLists: boolean;
	enableArchive: boolean;
	enableTrash: boolean;
	photoAdded: boolean;
	checklistHidden: boolean;
}) {
	return (
		<div className='flex flex-col items-center text-center'>
			<div className='relative mb-6 flex size-28 items-center justify-center'>
				<Confetti />
				<span className='flex size-24 animate-in items-center justify-center rounded-full bg-primary/10 text-primary duration-500 zoom-in-50'>
					<PartyPopper className='size-12' />
				</span>
			</div>

			<StepHeader
				className='mb-5'
				title='You’re all set!'
				description={
					checklistHidden ? 'You’ve already got the basics down. Enjoy Giftamizer!' : 'We’ve put a short getting-started checklist at the top of your Items page to help with the rest.'
				}
			/>

			<div className='flex flex-wrap justify-center gap-2'>
				<Chip variant='primary' icon={<Check />}>
					{enableLists ? 'Separate lists' : 'Sharing everything'}
				</Chip>
				{enableArchive && (
					<Chip variant='primary' icon={<Check />}>
						Archive on
					</Chip>
				)}
				{enableTrash && (
					<Chip variant='primary' icon={<Check />}>
						Trash on
					</Chip>
				)}
				{photoAdded && (
					<Chip variant='primary' icon={<Check />}>
						Photo added
					</Chip>
				)}
			</div>
		</div>
	);
}

function Note({ tone, className, children }: { tone: 'info' | 'warning'; className?: string; children: React.ReactNode }) {
	return (
		<div className={cn('flex items-start gap-2 rounded-lg px-3 py-2.5 text-sm', tone === 'info' ? 'bg-primary/10 text-foreground' : 'bg-status-planned/10 text-status-planned', className)}>
			{tone === 'info' ? <Info className='mt-0.5 size-4 shrink-0 text-primary' /> : <TriangleAlert className='mt-0.5 size-4 shrink-0' />}
			<span>{children}</span>
		</div>
	);
}

//#endregion
