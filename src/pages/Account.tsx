import * as React from 'react';

import { useSnackbar } from '../lib/snackbar';
import { useDebouncedCallback } from 'use-debounce';

import { Link, useLocation, useNavigate } from 'react-router-dom';
import { CircleHelp, Download, FileText, Lightbulb, ListChecks, Mail, ShieldCheck, Sparkles, TriangleAlert } from 'lucide-react';

import { TIP_IDS, useGetBlockedUsers, useGetDataExports, useGetProfile, useGetTour, useRequestDataExport, useSupabase, useUnblockUser, useUpdateProfile, useUpdateTour } from '../lib/useSupabase';
import { errorMessage } from '../lib/contentFilter';
import { CONTACT_EMAIL } from '../lib/terms';
import AppVersion from '../components/AppVersion';
import DataExportRow from '../components/DataExportRow';
import EmailEditor from '../components/EmailEditor';
import ImageCropper from '../components/ImageCropper';
import HomeSelector from '../components/HomeSelector';
import { FEATURE_COPY } from '../components/onboarding/copy';
import { useDemo } from '../lib/demo/DemoContext';

import { Button } from '../components/ui/button';
import { ConfirmDialog } from '../components/ui/confirm-dialog';
import { FormField } from '../components/ui/form-field';
import { Input } from '../components/ui/input';
import { PageHeader } from '../components/ui/page-header';
import { Separator } from '../components/ui/separator';
import { Spinner } from '../components/ui/spinner';
import { Switch } from '../components/ui/switch';
import { Textarea } from '../components/ui/textarea';
import { UserAvatar } from '../components/ui/avatar';

export interface GroupsWithoutCoOwner {
	id: string;
	name: string;
	owner_count: number;
}

function HelpRow({ icon, title, description, action }: { icon: React.ReactNode; title: React.ReactNode; description: React.ReactNode; action: React.ReactNode }) {
	return (
		<div className='flex items-center gap-3 p-3 sm:p-4'>
			<span className='flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary [&_svg]:size-4'>{icon}</span>
			<div className='flex min-w-0 flex-1 flex-col'>
				<p className='text-sm font-medium'>{title}</p>
				<p className='text-xs text-muted-foreground'>{description}</p>
			</div>
			<div className='shrink-0'>{action}</div>
		</div>
	);
}

function SettingRow({ label, helper, checked, onCheckedChange }: { label: React.ReactNode; helper?: React.ReactNode; checked: boolean; onCheckedChange: (checked: boolean) => void }) {
	const id = React.useId();
	return (
		<div className='flex flex-col gap-1'>
			<div className='flex items-center gap-2.5'>
				<Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
				<label htmlFor={id} className='cursor-pointer text-sm font-medium select-none'>
					{label}
				</label>
			</div>
			{helper && <p className='text-xs text-muted-foreground'>{helper}</p>}
		</div>
	);
}

/** People you've blocked, each with Unblock. */
function BlockedPeople() {
	const { enqueueSnackbar } = useSnackbar();
	const { data: blocked, isLoading } = useGetBlockedUsers();
	const unblockUser = useUnblockUser();

	const handleUnblock = (id: string, name: string) =>
		unblockUser
			.mutateAsync(id)
			.then(() => enqueueSnackbar(`You unblocked ${name}.`, { variant: 'success' }))
			.catch((err) => enqueueSnackbar(`Unable to unblock ${name}. ${errorMessage(err)}`, { variant: 'error' }));

	return (
		<div className='flex flex-col gap-3'>
			<h2 className='text-lg font-semibold'>Blocked people</h2>
			<p className='text-sm text-muted-foreground'>You don’t see the profiles, lists, items or activity of people you’ve blocked, and they can’t invite you to groups. They aren’t told.</p>

			{isLoading ? (
				<Spinner size={20} />
			) : blocked && blocked.length > 0 ? (
				<div className='flex flex-col divide-y divide-border rounded-xl border border-border'>
					{blocked.map((b) => {
						const name = b.profile ? `${b.profile.first_name} ${b.profile.last_name}`.trim() : 'Someone';
						return (
							<div key={b.blocked_id} className='flex items-center gap-3 p-3 sm:p-4'>
								<UserAvatar src={b.profile?.image} alt={name} className='size-9 shrink-0' />
								<p className='min-w-0 flex-1 truncate text-sm font-medium'>{name}</p>
								<Button variant='outline' size='sm' disabled={unblockUser.isLoading} onClick={() => handleUnblock(b.blocked_id, name)}>
									Unblock
								</Button>
							</div>
						);
					})}
				</div>
			) : (
				<p className='text-sm text-muted-foreground italic'>You haven’t blocked anyone.</p>
			)}
		</div>
	);
}

export default function Account() {
	const { enqueueSnackbar } = useSnackbar();
	const navigate = useNavigate();
	const location = useLocation();

	const { client, user } = useSupabase();
	const { data: profile } = useGetProfile();
	const demo = useDemo();

	const [firstName, setFirstName] = React.useState('');
	const [lastName, setLastName] = React.useState('');
	const [image, setImage] = React.useState<string | undefined>();
	const [bio, setBio] = React.useState('');
	const [home, setHome] = React.useState('/');

	// the Feed is on by default
	const [enableFeed, setEnableFeed] = React.useState(true);
	const [enableLists, setEnableLists] = React.useState(false);
	const [enableArchive, setEnableArchive] = React.useState(false);
	const [enableTrash, setEnableTrash] = React.useState(false);

	const [enableSnowFall, setEnableSnowFall] = React.useState(false);

	const [emailPromotional, setEmailPromotional] = React.useState(false);
	const [emailInvites, setEmailInvites] = React.useState(false);

	const [groupsWithoutCoOwner, setGroupsWithoutCoOwner] = React.useState<GroupsWithoutCoOwner[] | undefined>();

	const [saveStatus, setSaveStatus] = React.useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

	const deleteOpen = location.hash === '#my-account-delete';
	// A second tap while the delete is running would hit an account that is already gone
	const [deleting, setDeleting] = React.useState(false);
	const deletingRef = React.useRef(false);

	//
	// Privacy: "Request my data" exports
	const { data: dataExports } = useGetDataExports();
	const requestDataExport = useRequestDataExport();
	const exportProcessing = dataExports?.some((e) => e.status === 'processing') ?? false;
	const privacyRef = React.useRef<HTMLDivElement>(null);

	// The "Your data is ready" notification links here.
	React.useEffect(() => {
		if (location.hash === '#privacy') privacyRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
	}, [location.hash]);

	const handleRequestDataExport = async () => {
		await requestDataExport
			.mutateAsync()
			.then(() => enqueueSnackbar('We’re getting your data ready. We’ll let you know when it’s done.', { variant: 'success' }))
			.catch((err) => enqueueSnackbar(`Unable to request your data! ${err.message}`, { variant: 'error' }));
	};

	//
	// Onboarding (welcome dialog, checklist, tips)
	const { data: tour } = useGetTour();
	const updateTour = useUpdateTour();
	const dismissedTips = TIP_IDS.filter((id) => tour?.[id]);

	// Skip the autosave effects that fire when the profile first loads (and populates the fields below)
	const skipTextSaveRef = React.useRef(true);
	const skipImmediateSaveRef = React.useRef(true);

	// Hydrate the form from the profile exactly once. Once loaded, local state is the source of
	// truth: re-syncing on every profile change would clobber an in-flight edit whenever this
	// component's own save round-trips (the cache updates with a response that predates a second,
	// still-pending edit), silently reverting it.
	const profileLoadedRef = React.useRef(false);

	React.useEffect(() => {
		const loadProfile = async () => {
			if (profile && !profileLoadedRef.current) {
				profileLoadedRef.current = true;

				setFirstName(profile.first_name);
				setLastName(profile.last_name);
				setImage(profile.image);
				setBio(profile.bio);
				setHome(profile.home);

				setEnableFeed(profile.enable_feed !== false);
				setEnableLists(profile.enable_lists);
				setEnableArchive(profile.enable_archive);
				setEnableTrash(profile.enable_trash);

				setEnableSnowFall(profile.enable_snowfall);

				setEmailPromotional(profile.email_promotional);
				setEmailInvites(profile.email_invites);
			}

			const { data, error } = await client.rpc('get_groups_without_coowner', { owner_id: user.id });

			if (error) {
				console.log(error);

				enqueueSnackbar('Unable to query groups you own!', {
					variant: 'error',
				});
			} else {
				setGroupsWithoutCoOwner(data! as GroupsWithoutCoOwner[]);
			}
		};

		loadProfile();
	}, [client, enqueueSnackbar, user, profile]);

	const updateProfile = useUpdateProfile();

	// The update mutation always PATCHes the full profile row, so firing it concurrently (e.g.
	// two switches toggled back-to-back) races - whichever response lands last wins the cache,
	// even if it was sent first with now-stale field values. Serialize saves through this ref so
	// only one mutation is ever in flight; anything requested meanwhile is replayed afterwards
	// using the latest state (never a stale snapshot).
	const buildProfileUpdate = (): Parameters<typeof updateProfile.mutateAsync>[0] => ({
		first_name: firstName.trim(),
		last_name: lastName.trim(),
		image: image,
		bio: bio.trim(),
		home: home,
		enable_feed: enableFeed,
		enable_lists: enableLists,
		enable_archive: enableArchive,
		enable_trash: enableTrash,
		enable_snowfall: enableSnowFall,
		email_promotional: emailPromotional,
		email_invites: emailInvites,
		avatar_token: profile?.avatar_token!,
	});
	const buildProfileUpdateRef = React.useRef(buildProfileUpdate);
	buildProfileUpdateRef.current = buildProfileUpdate;

	const savingRef = React.useRef(false);
	const pendingRef = React.useRef(false);

	const flushSave = React.useCallback(() => {
		if (savingRef.current) {
			pendingRef.current = true;
			return;
		}

		const update = buildProfileUpdateRef.current();
		if (update.first_name.length === 0 || update.last_name.length === 0) return;

		savingRef.current = true;
		setSaveStatus('saving');

		updateProfile
			.mutateAsync(update)
			.then(() => setSaveStatus('saved'))
			.catch((error) => {
				setSaveStatus('error');
				enqueueSnackbar(`Unable to update your profile. ${errorMessage(error)}`, {
					variant: 'error',
				});
			})
			.finally(() => {
				savingRef.current = false;

				if (pendingRef.current) {
					pendingRef.current = false;
					flushSave();
				}
			});
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [updateProfile.mutateAsync, enqueueSnackbar]);

	const debouncedFlush = useDebouncedCallback(flushSave, 800);

	// Text fields debounce while the user is typing
	React.useEffect(() => {
		if (skipTextSaveRef.current) {
			skipTextSaveRef.current = false;
			return;
		}

		debouncedFlush();
	}, [firstName, lastName, bio, debouncedFlush]);

	// Switches, the home dropdown, and the avatar image commit immediately
	React.useEffect(() => {
		if (skipImmediateSaveRef.current) {
			skipImmediateSaveRef.current = false;
			return;
		}

		flushSave();
	}, [image, home, enableFeed, enableLists, enableArchive, enableTrash, enableSnowFall, emailPromotional, emailInvites, flushSave]);

	const handleDelete = async () => {
		if (deletingRef.current) return;
		deletingRef.current = true;
		setDeleting(true);

		const { data, error } = await client.functions.invoke('delete', {
			body: {
				user_id: user.id,
			},
		});

		if (error) {
			console.log(error);
			enqueueSnackbar(`Unable to delete your account. ${error}`, {
				variant: 'error',
			});
			deletingRef.current = false;
			setDeleting(false);
		}

		if (data === 'ok') {
			client.auth.signOut();
			navigate('/');
			enqueueSnackbar(`Your Giftamizer account and users data has been deleted.`, {
				variant: 'success',
			});
		}
	};

	return (
		<>
			<PageHeader
				crumbs={[{ label: 'My Account' }]}
				actions={
					<>
						{saveStatus === 'saving' && (
							<span className='flex items-center gap-1.5 text-sm text-muted-foreground'>
								<Spinner size={14} />
								Saving...
							</span>
						)}
						{saveStatus === 'saved' && <span className='text-sm text-muted-foreground'>Saved</span>}
					</>
				}
			/>

			<div className='mx-auto flex max-w-3xl flex-col gap-6 px-4 pt-6 pb-12'>
				<div className='flex flex-col gap-4'>
					<ImageCropper value={image} onChange={setImage} aspectRatio={1} />

					<h2 className='text-lg font-semibold'>Account Settings</h2>

					<div className='grid gap-4 sm:grid-cols-2'>
						<FormField label='First Name' required>
							<Input value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
						</FormField>
						<FormField label='Last Name' required>
							<Input value={lastName} onChange={(e) => setLastName(e.target.value)} required />
						</FormField>
					</div>

					<FormField label='Bio' helperText={`${bio.length} / 250`}>
						<Textarea rows={3} maxLength={250} value={bio} onChange={(e) => setBio(e.target.value)} />
					</FormField>

					<HomeSelector value={home} onChange={setHome} />

					{user.app_metadata.provider === 'email' && <EmailEditor />}
				</div>

				<Separator />

				<div className='flex flex-col gap-4'>
					<h2 className='text-lg font-semibold'>Features</h2>

					<SettingRow
						label='Feed'
						helper='See what other people in your groups add and change. Turn off to hide the Feed page and its menu item.'
						checked={enableFeed}
						onCheckedChange={(checked) => {
							setEnableFeed(checked);

							// don't leave the Feed as the start page once it's turned off
							if (!checked && home === '/feed') setHome('/');
						}}
					/>

					<SettingRow
						label='Lists'
						helper={FEATURE_COPY.lists.settingsHelper}
						checked={enableLists}
						onCheckedChange={(checked) => {
							setEnableLists(checked);
						
							if (!checked && location.pathname.startsWith('/lists')) navigate('/');
						}}
					/>

					<SettingRow
						label='Trash'
						helper={FEATURE_COPY.trash.settingsHelper}
						checked={enableTrash}
						onCheckedChange={(checked) => {
							setEnableTrash(checked);

							if (!checked && location.pathname.startsWith('/trash')) navigate('/');
						}}
					/>

					<SettingRow
						label='Archive'
						helper={FEATURE_COPY.archive.settingsHelper}
						checked={enableArchive}
						onCheckedChange={(checked) => {
							setEnableArchive(checked);

							if (!checked && location.pathname.startsWith('/archive')) navigate('/');
						}}
					/>

					{(new Date().getMonth() === 10 || new Date().getMonth() === 11 || new Date().getMonth() === 0) && (
						<SettingRow label='Snow Fall ❄️' helper='Only available Nov-Jan.' checked={enableSnowFall} onCheckedChange={(checked) => setEnableSnowFall(checked)} />
					)}
				</div>

				<Separator />

				<div className='flex flex-col gap-4'>
					<h2 className='text-lg font-semibold'>Email Settings</h2>

					<SettingRow
						label='Promotional'
						helper='New products and feature updates, as well as occasional company announcements and maintenance downtimes'
						checked={emailPromotional}
						onCheckedChange={(checked) => setEmailPromotional(checked)}
					/>

					<SettingRow label='Invites' helper='Get notified when someone invites you to a new group' checked={emailInvites} onCheckedChange={(checked) => setEmailInvites(checked)} />
				</div>

				<Separator />

				<div className='flex flex-col gap-3'>
					<h2 className='text-lg font-semibold'>Help</h2>

					<div className='flex flex-col divide-y divide-border rounded-xl border border-border'>
						<HelpRow
							icon={<Sparkles />}
							title='Welcome & setup'
							description='Replay the welcome screens and review how your items are shared.'
							action={
								<Button
									variant='outline'
									size='sm'
									onClick={() => {
										updateTour.mutate({ welcome: false });
										navigate('/items');
									}}
								>
									Replay
								</Button>
							}
						/>

						{tour?.checklist_hidden && (
							<HelpRow
								icon={<ListChecks />}
								title='Getting started checklist'
								description='Show the checklist at the top of your Items page again.'
								action={
									<Button
										variant='outline'
										size='sm'
										onClick={() => {
											updateTour.mutate({ checklist_hidden: false });
											navigate('/items');
										}}
									>
										Show
									</Button>
								}
							/>
						)}

						<HelpRow
							icon={<Lightbulb />}
							title='Tips'
							description={dismissedTips.length > 0 ? `Bring back the ${dismissedTips.length === 1 ? 'tip' : `${dismissedTips.length} tips`} you’ve dismissed.` : 'You haven’t dismissed any tips.'}
							action={
								<Button
									variant='outline'
									size='sm'
									disabled={dismissedTips.length === 0}
									onClick={() => {
										updateTour.mutate(Object.fromEntries(TIP_IDS.map((id) => [id, false])));
										enqueueSnackbar('Tips will show up again where they apply.', { variant: 'success' });
									}}
								>
									Reset
								</Button>
							}
						/>

						<HelpRow
							icon={<CircleHelp />}
							title='Contact us'
							description='Having trouble, or have a question or idea? We’d love to hear from you.'
							action={
								<Button variant='outline' size='sm' asChild>
									<Link to='/support'>Get help</Link>
								</Button>
							}
						/>
					</div>
				</div>

				<Separator />

				<div className='flex flex-col gap-3'>
					<h2 className='text-lg font-semibold'>Safety &amp; contact</h2>

					<div className='flex flex-col divide-y divide-border rounded-xl border border-border'>
						<HelpRow
							icon={<ShieldCheck />}
							title='Report something'
							description='Use the ⋮ menu next to any person, item, list or group to report it or block someone. We review reports within 24 hours.'
							action={null}
						/>

						<HelpRow
							icon={<Mail />}
							title='Email us'
							description={`Report a concern or ask us anything at ${CONTACT_EMAIL}.`}
							action={
								<Button variant='outline' size='sm' asChild>
									<a href={`mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent('Giftamizer')}`}>Email</a>
								</Button>
							}
						/>

						<HelpRow
							icon={<FileText />}
							title='Terms & privacy'
							description='Read our Terms & Conditions, including the rules for what you share, and our Privacy Policy.'
							action={
								<div className='flex gap-2'>
									<Button variant='outline' size='sm' asChild>
										<Link to='/terms'>Terms</Link>
									</Button>
									<Button variant='outline' size='sm' asChild>
										<Link to='/policy'>Privacy</Link>
									</Button>
								</div>
							}
						/>
					</div>
				</div>

				<Separator />

				<BlockedPeople />

				<Separator />

				{demo.isDemo ? (
					<div className='flex flex-col gap-3 rounded-xl border border-primary/25 bg-primary/5 p-4'>
						<p className='flex items-center gap-2 font-semibold'>
							<Sparkles className='size-4 text-primary' />
							Account tools appear once you create an account
						</p>
						<p className='text-sm text-muted-foreground'>
							Changing your email, downloading your data and deleting your account aren’t part of the demo. Create a free account and everything you added here comes with you.
						</p>
						<div>
							<Button onClick={() => demo.convert()}>Create free account</Button>
						</div>
					</div>
				) : (
					<>
						<div className='flex flex-col gap-3'>
							<h2 className='text-xl font-semibold'>Danger Zone</h2>

							<div className='flex flex-col gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4'>
								<p className='flex items-center gap-2 font-semibold text-destructive'>
									<TriangleAlert className='size-4' />
									Delete Account
								</p>

								{groupsWithoutCoOwner && groupsWithoutCoOwner.length > 0 ? (
									<>
										<p className='text-sm'>
											Your account is currently an owner of {groupsWithoutCoOwner.length > 1 ? 'these groups' : 'this group'}:{' '}
											{groupsWithoutCoOwner.map((g, i) => (
												<React.Fragment key={i}>
													<Link to={`/groups/${g.id}#group-settings`} className='text-primary underline-offset-4 hover:underline'>
														{g.name}
													</Link>
													{i !== groupsWithoutCoOwner.length - 1 && ', '}
												</React.Fragment>
											))}
										</p>
										<p className='text-sm'>You must add another owner or delete {groupsWithoutCoOwner.length > 1 ? 'these groups' : 'this group'} before you can delete your account.</p>
									</>
								) : (
									<p className='text-sm font-bold'>This action is permanent! All user data will be deleted.</p>
								)}

								<div>
									<Button
										variant='outline'
										className='border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive'
										disabled={!groupsWithoutCoOwner || groupsWithoutCoOwner.length > 0}
										onClick={() => navigate('#my-account-delete')}
									>
										Delete My Account
									</Button>
								</div>
							</div>
						</div>

						<Separator />

						<div id='privacy' ref={privacyRef} className='flex scroll-mt-16 flex-col gap-3'>
							<h2 className='text-lg font-semibold'>Privacy</h2>

							<div className='flex flex-col divide-y divide-border rounded-xl border border-border'>
								<HelpRow
									icon={<Download />}
									title='Request my data'
									description='Get a copy of your profile, items, lists, groups and photos, plus a page to browse it all. Each download is available for 14 days.'
									action={
										<Button variant='outline' size='sm' loading={requestDataExport.isLoading} disabled={exportProcessing} onClick={handleRequestDataExport}>
											Request
										</Button>
									}
								/>

								{dataExports?.map((dataExport) => <DataExportRow key={dataExport.id} dataExport={dataExport} />)}
							</div>
						</div>
					</>
				)}

				<AppVersion />
			</div>

			<ConfirmDialog
				open={deleteOpen}
				onOpenChange={(next) => {
					if (!next) navigate('#');
				}}
				title='Delete Account'
				description={<b>This action is permanent! All user data will be deleted.</b>}
				confirmText='Yes Delete my Account'
				destructive
				loading={deleting}
				onConfirm={() => {
					// same guard as the old dialog's disabled confirm button
					if (groupsWithoutCoOwner && groupsWithoutCoOwner.length === 0) handleDelete();
				}}
			/>
		</>
	);
}
