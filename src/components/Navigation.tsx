import * as React from 'react';
import { Link, useNavigate, useLocation, Location } from 'react-router-dom';
import { SnackbarKey, useSnackbar } from '../lib/snackbar';

import { useSupabase, useRealtime, useGetProfile, useGetLists, useFeedUnreadCount, useChecklist } from '../lib/useSupabase';
import { GroupType, ListType, UserRoles } from '../lib/useSupabase/types';

import { TransitionGroup } from 'react-transition-group';
import Snowfall from 'react-snowfall';
import { Archive, ChevronDown, ChevronUp, CircleHelp, ClipboardList, LogOut, Menu, Newspaper, Podcast, Settings, ShoppingCart, Trash2, UserPlus, Users, X } from 'lucide-react';

import Notifications from './Notifications';
import OfflineBanner from './OfflineBanner';
import DemoBanner, { DemoExitDialog } from './DemoBanner';
import { useDemo } from '../lib/demo/DemoContext';
import PullToRefresh from './PullToRefresh';
import GettingStartedChecklist from './onboarding/GettingStartedChecklist';
import { ProgressRing } from './onboarding/ProgressRing';
import WelcomeDialog from './onboarding/WelcomeDialog';
import { GiftIcon } from './SvgIcons';
import { useGetGroups } from '../lib/useSupabase/hooks/useGroup';
import { useGetSupportConfigured } from '../lib/useSupabase/hooks/useSupport';

import { APP_SCROLL_ID, cn, useMediaQuery } from '../lib/utils';
import { ThemePicker } from './theme/ThemePicker';
import { Collapse } from './ui/collapse';
import { Chip } from './ui/chip';
import { NotificationBadge } from './ui/notification-badge';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { UserAvatar } from './ui/avatar';
import { Spinner } from './ui/spinner';
import { Separator } from './ui/separator';
import { SimpleTooltip } from './ui/tooltip';
import { isDevBuild } from '../lib/platform';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from './ui/dropdown-menu';
import { Sheet, SheetClose, SheetContent, SheetTitle } from './ui/sheet';

const SIDEBAR_OPEN = 'w-60';
const SIDEBAR_CLOSED = 'w-16';
const MAIN_OPEN = 'md:pl-60';
const MAIN_CLOSED = 'md:pl-16';

// Note: no `flex-1` here — inside the column-direction <nav> its 0% basis
// applies to the height and defeats h-11. Rows that share a line with an
// expand chevron add `flex-1` themselves (there the main axis is the width).
function navRowClasses(selected: boolean, drawerOpen: boolean) {
	return cn(
		'flex h-11 shrink-0 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
		'[&_svg]:size-5 [&_svg]:shrink-0',
		selected ? 'bg-primary/10 text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
		!drawerOpen && 'justify-center px-0',
	);
}

/**
 * "Getting started" row with a progress ring. On the desktop sidebar it opens
 * the checklist in a popover, so it's reachable from any page; in the mobile
 * drawer it links to the Items page, where the full checklist card lives.
 */
function ChecklistNavRow({ expanded, inDrawer }: { expanded: boolean; inDrawer: boolean }) {
	const { visible, isLoading, doneCount, total } = useChecklist();
	const [open, setOpen] = React.useState(false);

	if (!visible || isLoading) return null;

	const label = `Getting started, ${doneCount} of ${total} done`;
	const content = (
		<>
			<ProgressRing value={doneCount} max={total} />
			{expanded && (
				<>
					<span className='flex-1 truncate text-left'>Getting started</span>
					<span className='text-xs tabular-nums'>
						{doneCount}/{total}
					</span>
				</>
			)}
		</>
	);

	return (
		<>
			<nav className='flex flex-col gap-0.5 px-2'>
				{inDrawer ? (
					<Link to='/items' aria-label={label} className={navRowClasses(false, true)}>
						{content}
					</Link>
				) : (
					<Popover open={open} onOpenChange={setOpen}>
						<SimpleTooltip title={expanded ? undefined : 'Getting started'} side='right'>
							<PopoverTrigger asChild>
								<button type='button' aria-label={label} className={cn(navRowClasses(open, expanded), 'w-full cursor-pointer')}>
									{content}
								</button>
							</PopoverTrigger>
						</SimpleTooltip>
						<PopoverContent side='right' align='end' sideOffset={12} className='w-96 max-w-[calc(100vw-2rem)] p-0'>
							<GettingStartedChecklist variant='compact' onNavigate={() => setOpen(false)} />
						</PopoverContent>
					</Popover>
				)}
			</nav>
			<Separator className='my-2' />
		</>
	);
}

interface RenderGroupItemOptions {
	group: GroupType;
	location: Location;
}
function renderGroupItem({ group, location }: RenderGroupItemOptions) {
	const selected = location.pathname.startsWith(`/groups/${group.id}`);
	return (
		<Link
			to={`/groups/${group.id}`}
			className={cn(
				'mx-2 flex h-10 items-center gap-2.5 rounded-lg py-1 pr-2 pl-6 text-sm transition-colors',
				selected ? 'bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
			)}
		>
			<UserAvatar
				src={group.image}
				alt={group.name}
				className={cn('size-7 text-xs', !selected && '[&_[data-slot=avatar-fallback]]:bg-muted [&_[data-slot=avatar-fallback]]:text-muted-foreground')}
			/>
			<span className='truncate'>{group.name}</span>
		</Link>
	);
}

interface RenderListItemOptions {
	list: ListType;
	location: Location;
}
function renderListItem({ list, location }: RenderListItemOptions) {
	const selected = location.pathname.startsWith(`/lists/${list.id}`);
	return (
		<Link
			to={`/lists/${list.id}`}
			className={cn(
				'mx-2 flex h-10 items-center gap-2.5 rounded-lg py-1 pr-2 pl-6 text-sm transition-colors',
				selected ? 'bg-primary/10 font-medium text-primary' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
			)}
		>
			<UserAvatar
				src={list.image}
				alt={list.name}
				fallback={<ClipboardList className='size-4' />}
				className={cn('size-7 text-xs', !selected && '[&_[data-slot=avatar-fallback]]:bg-muted [&_[data-slot=avatar-fallback]]:text-muted-foreground')}
			/>
			<span className='truncate'>{list.name}</span>
		</Link>
	);
}

const Navigation: React.FC<{ children: React.JSX.Element }> = ({ children }) => {
	const { enqueueSnackbar, closeSnackbar } = useSnackbar();
	const navigate = useNavigate();
	const location = useLocation();
	const isDesktop = useMediaQuery('(min-width: 900px)');

	const { client, user } = useSupabase();
	const { data: profile, isLoading, refetch: refetchProfile } = useGetProfile();
	const demo = useDemo();
	const [demoExitOpen, setDemoExitOpen] = React.useState(false);

	const { data: groups } = useGetGroups();
	const { data: lists } = useGetLists();
	const { data: supportConfigured } = useGetSupportConfigured();
	// the Feed is on unless the user explicitly turned it off in Settings
	const feedEnabled = profile?.enable_feed !== false;
	const { data: feedUnread = 0 } = useFeedUnreadCount(feedEnabled);

	useRealtime({ table: 'profiles', event: 'UPDATE', filter: `user_id=eq.${user.id}` }, () => {
		refetchProfile();
	});

	// handle homepage redirect
	React.useEffect(() => {
		// Read the address as it is now, not as this render saw it: a link that opened the app may have
		// navigated away from "/" since, and redirecting then would replace the linked page with the home page.
		if (window.location.pathname !== '/' || !profile?.home || profile.home === '/') return;
		navigate(`${profile.home}${window.location.hash}`, { replace: true });
	}, [location.pathname, location.hash, profile, navigate]);

	const [drawerOpen, setDrawerOpen] = React.useState(true);
	const [groupsOpen, setGroupsOpen] = React.useState(true);
	const [listsOpen, setListsOpen] = React.useState(true);

	const toggleDrawer = () => {
		setDrawerOpen(!drawerOpen);
	};

	// mobile slide-in nav drawer (the desktop sidebar is hidden below md)
	const [mobileNavOpen, setMobileNavOpen] = React.useState(false);
	React.useEffect(() => {
		if (isDesktop) setMobileNavOpen(false);
	}, [isDesktop]);

	// Both come in the user's own order (Lists / Groups pages). Memberships are
	// pinned by default, so a pending invite has to be left out explicitly.
	const pinnedLists = lists?.filter((l) => l.pinned === true) ?? [];
	const pinnedGroups = groups?.filter((g) => g.my_membership[0].pinned === true && !g.my_membership[0].invite) ?? [];

	const feedSelected = location.pathname.startsWith('/feed');
	const itemsSelected = location.pathname === '/' || location.pathname === '/items';
	const listsSelected =
		location.pathname.startsWith('/lists') &&
		!lists
			?.filter((l) => l.pinned === true)
			.map((l) => l.id)
			.includes(location.pathname?.split('/lists/')?.[1]?.split('/')?.[0]);
	const groupsSelected =
		location.pathname.startsWith('/groups') &&
		!pinnedGroups
			.map((g) => g.id)
			.includes(location.pathname?.split('/groups/')?.[1]?.split('/')?.[0]);

	const mobileNavValue = (() => {
		switch (true) {
			case location.pathname === '/' || location.pathname === '/items':
				return 0;
			case location.pathname.startsWith('/list'):
				return 1;
			case location.pathname.startsWith('/group'):
				return 2;
			case location.pathname.startsWith('/shopping'):
				return 3;
			case location.pathname.startsWith('/feed'):
				return 4;
			default:
				return -1;
		}
	})();

	// Sidebar contents, shared by the desktop <aside> and the mobile drawer.
	// `expanded` shows labels / pinned sub-items; `inDrawer` is the mobile slide-in copy.
	const renderSidebarNav = (expanded: boolean, inDrawer: boolean) => (
		<>
			<nav className='flex flex-col gap-0.5 px-2'>
				{feedEnabled && (
					<Link to='/feed' className={navRowClasses(feedSelected, expanded)}>
						<NotificationBadge count={feedUnread}>
							<Newspaper />
						</NotificationBadge>
						{expanded && <span className='truncate'>Feed</span>}
					</Link>
				)}

				<Link to='/items' className={navRowClasses(itemsSelected, expanded)}>
					<GiftIcon />
					{expanded && <span className='truncate'>Items</span>}
				</Link>

				{profile?.enable_lists && lists && (
					<>
						<div className='flex items-center'>
							<Link to='/lists' className={cn(navRowClasses(!!listsSelected, expanded), 'min-w-0 flex-1')}>
								<ClipboardList />
								{expanded && <span className='truncate'>Lists</span>}
							</Link>
							{expanded && pinnedLists.length > 0 && (
								<button
									type='button'
									onClick={(e) => {
										e.preventDefault();
										setListsOpen(!listsOpen);
									}}
									className='flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground'
								>
									{listsOpen ? <ChevronUp className='size-4' /> : <ChevronDown className='size-4' />}
								</button>
							)}
						</div>
						{/* Gated on pin count too — an always-mounted collapse leaves an empty
						    py-0.5 row (plus the nav's gap on both sides) between the nav items. */}
						<Collapse in={listsOpen && expanded && pinnedLists.length > 0} unmountOnExit>
							<div className='flex flex-col gap-0.5 py-0.5'>
								<TransitionGroup component={null}>
									{pinnedLists.map((list) => (
										<Collapse key={list.id}>{renderListItem({ list, location })}</Collapse>
									))}
								</TransitionGroup>
							</div>
						</Collapse>
					</>
				)}

				<div className='flex items-center'>
					<Link to='/groups' className={cn(navRowClasses(!!groupsSelected, expanded), 'min-w-0 flex-1')}>
						<Users />
						{expanded && <span className='truncate'>Groups</span>}
					</Link>
					{expanded && pinnedGroups.length > 0 && (
						<button
							type='button'
							onClick={(e) => {
								e.preventDefault();
								setGroupsOpen(!groupsOpen);
							}}
							className='flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground'
						>
							{groupsOpen ? <ChevronUp className='size-4' /> : <ChevronDown className='size-4' />}
						</button>
					)}
				</div>
				<Collapse in={groupsOpen && expanded && pinnedGroups.length > 0} unmountOnExit>
					<div className='flex flex-col gap-0.5 py-0.5'>
						<TransitionGroup component={null}>
							{pinnedGroups.map((group) => (
								<Collapse key={group.id}>{renderGroupItem({ group, location })}</Collapse>
							))}
						</TransitionGroup>
					</div>
				</Collapse>
			</nav>

			<Separator className='my-2' />

			<nav className='flex flex-col gap-0.5 px-2'>
				<Link to='/shopping' className={navRowClasses(location.pathname === '/shopping', expanded)}>
					<ShoppingCart />
					{expanded && <span className='truncate'>Shopping List</span>}
				</Link>
			</nav>

			{(profile?.enable_archive || profile?.enable_trash) && (
				<>
					<Separator className='my-2' />
					<nav className='flex flex-col gap-0.5 px-2'>
						{profile?.enable_archive && (
							<Link to='/archive' className={navRowClasses(location.pathname === '/archive', expanded)}>
								<Archive />
								{expanded && <span className='truncate'>Archive</span>}
							</Link>
						)}
						{profile?.enable_trash && (
							<Link to='/trash' className={navRowClasses(location.pathname === '/trash', expanded)}>
								<Trash2 />
								{expanded && <span className='truncate'>Trash</span>}
							</Link>
						)}
					</nav>
				</>
			)}

			<div className='mt-auto flex flex-col pb-2'>
				<ChecklistNavRow expanded={expanded} inDrawer={inDrawer} />
				{supportConfigured && (
					<>
						<nav className='flex flex-col gap-0.5 px-2'>
							<Link to='/support' className={navRowClasses(location.pathname === '/support', expanded)}>
								<CircleHelp />
								{expanded && <span className='truncate'>Support</span>}
							</Link>
						</nav>
						<Separator className='my-2' />
					</>
				)}
				<nav className='flex flex-col gap-0.5 px-2'>
					<Link to='/account' className={navRowClasses(location.pathname === '/account', expanded)}>
						<Settings />
						{expanded && <span className='truncate'>Settings</span>}
					</Link>
				</nav>
			</div>
		</>
	);

	return (
		<div className='min-h-dvh'>
			{(new Date().getMonth() === 10 || new Date().getMonth() === 11 || new Date().getMonth() === 0) && profile?.enable_snowfall && (
				<div style={{ position: 'fixed', top: 0, left: 0, height: '100%', width: '100%', zIndex: 5000, pointerEvents: 'none' }}>
					<Snowfall snowflakeCount={window.innerWidth * 0.035} />
				</div>
			)}

			{/* ------------------------------- Header ------------------------------- */}
			<header className='fixed inset-x-0 top-0 z-40 flex h-[calc(3.5rem+var(--sat))] items-center gap-2 border-b border-border bg-sidebar pt-[var(--sat)] pr-[max(0.75rem,var(--sar))] pl-[max(0.75rem,var(--sal))]'>
				<button
					type='button'
					aria-label='open drawer'
					onClick={() => (isDesktop ? toggleDrawer() : setMobileNavOpen(true))}
					className='flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50'
				>
					<Menu className='size-5' />
				</button>

				<Link to={profile?.home ?? '/'} className='flex items-center gap-2 rounded-lg px-1.5 py-1 outline-none focus-visible:ring-2 focus-visible:ring-ring/50'>
					<GiftIcon className='size-6 text-primary' />
					<span className='text-lg font-semibold tracking-tight'>Giftamizer</span>
				</Link>

				{isDevBuild && (
					<Chip variant='festive' size='sm' className='font-semibold uppercase'>
						Dev
					</Chip>
				)}

				<div className='flex-1' />

				<div className='flex items-center gap-1.5'>
					{profile?.roles?.roles.includes(UserRoles.debug) && (
						<SimpleTooltip title='Get Realtime Channels'>
							<button
								type='button'
								onClick={() => {
									var channels = client.getChannels();
									enqueueSnackbar(`${channels.length} Channels:`, {
										variant: 'info',
										action: (snackbarId: SnackbarKey | undefined) => (
											<React.Fragment>
												{channels.map((c) => (
													<>
														{c.topic}
														<br />
													</>
												))}
												<button type='button' aria-label='close' className='cursor-pointer rounded-md p-1 hover:bg-accent' onClick={() => closeSnackbar(snackbarId)}>
													<X className='size-4' />
												</button>
											</React.Fragment>
										),
									});
									console.log(channels);
								}}
								className='flex size-9 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50'
							>
								<Podcast className='size-5' />
							</button>
						</SimpleTooltip>
					)}

					<Notifications />

					<DropdownMenu>
						<DropdownMenuTrigger asChild disabled={isLoading}>
							<button type='button' className='profile-icon flex cursor-pointer items-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring/50'>
								{isLoading ? <Spinner size={28} /> : <UserAvatar src={profile?.image || '/defaultAvatar.png'} alt={profile?.first_name} className='size-9' />}
							</button>
						</DropdownMenuTrigger>
						<DropdownMenuContent align='end' sideOffset={8} className='w-64'>
							<DropdownMenuLabel className='text-xs font-normal text-muted-foreground'>Theme</DropdownMenuLabel>
							<ThemePicker className='px-2 pb-1.5' />
							<DropdownMenuSeparator />

							<DropdownMenuItem asChild className='md:hidden'>
								<Link to='/account'>
									<Settings />
									User Settings
								</Link>
							</DropdownMenuItem>

							{demo.isDemo ? (
								<>
									<DropdownMenuItem onClick={() => demo.convert()}>
										<UserPlus />
										Create free account
									</DropdownMenuItem>
									<DropdownMenuItem onClick={() => setDemoExitOpen(true)}>
										<LogOut />
										Exit demo
									</DropdownMenuItem>
								</>
							) : (
								<DropdownMenuItem
									onClick={() => {
										client.auth.signOut();
										navigate('/signin');
									}}
								>
									<LogOut />
									Logout
								</DropdownMenuItem>
							)}

							{supportConfigured && (
								<>
									<DropdownMenuSeparator className='md:hidden' />
									<DropdownMenuItem asChild className='md:hidden'>
										<Link to='/support'>
											<CircleHelp />
											Support
										</Link>
									</DropdownMenuItem>
								</>
							)}
						</DropdownMenuContent>
					</DropdownMenu>
				</div>
			</header>

			{/* ------------------------------- Sidebar ------------------------------ */}
			<aside
				className={cn(
					'fixed top-[calc(3.5rem+var(--sat))] bottom-0 left-0 z-30 hidden flex-col overflow-x-hidden border-r border-sidebar-border bg-sidebar pt-2 whitespace-nowrap transition-[width] duration-200 ease-in-out md:flex',
					drawerOpen ? SIDEBAR_OPEN : SIDEBAR_CLOSED,
				)}
			>
				{renderSidebarNav(drawerOpen, false)}
			</aside>

			{/* -------------------------------- Main -------------------------------- */}
			{/* The content scrolls in its own box between the app bar and the mobile bottom nav,
			    so the scrollbar never runs up beside the app bar. Sticky headers stick to its top. */}
			<main
				className={cn(
					'fixed inset-x-0 top-[calc(3.5rem+var(--sat))] bottom-[calc(4rem+var(--sab))] flex flex-col transition-[padding] duration-200 ease-in-out md:bottom-0',
					drawerOpen ? MAIN_OPEN : MAIN_CLOSED,
				)}
			>
				<DemoBanner />
				<OfflineBanner />
				<PullToRefresh />
				<div id={APP_SCROLL_ID} className='min-h-0 flex-1 overflow-y-auto overscroll-none pb-4 md:pb-8'>
					{children}
				</div>
			</main>

			{demo.isDemo && <DemoExitDialog open={demoExitOpen} onOpenChange={setDemoExitOpen} />}

			{/* ---------------------------- Mobile nav drawer ---------------------------- */}
			<Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
				<SheetContent
					className='md:hidden'
					onClick={(e) => {
						// close on any link tap (including the current page); the
						// lists/groups expand chevrons are buttons, so they stay open
						if ((e.target as Element).closest('a')) setMobileNavOpen(false);
					}}
				>
					<div className='flex h-14 shrink-0 items-center gap-2 border-b border-border px-3'>
						<SheetClose
							aria-label='close drawer'
							className='flex size-9 shrink-0 cursor-pointer items-center justify-center rounded-lg text-muted-foreground transition-colors outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/50'
						>
							<X className='size-5' />
						</SheetClose>
						<div className='flex items-center gap-2 px-1.5 py-1'>
							<GiftIcon className='size-6 text-primary' />
							<SheetTitle className='text-lg leading-normal'>Giftamizer</SheetTitle>
						</div>
					</div>
					<div className='flex flex-1 flex-col overflow-x-hidden overflow-y-auto pt-2 whitespace-nowrap'>{renderSidebarNav(true, true)}</div>
				</SheetContent>
			</Sheet>

			{/* ---------------------------- Mobile bottom nav ---------------------------- */}
			<nav
				data-slot='bottom-nav'
				className='fixed inset-x-0 bottom-0 z-40 flex h-[calc(4rem+var(--sab))] items-stretch border-t border-border bg-sidebar pr-[var(--sar)] pb-[var(--sab)] pl-[var(--sal)] md:hidden'>
				{feedEnabled && (
					<button
						type='button'
						onClick={() => navigate('/feed')}
						className={cn(
							'flex flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors [&_svg]:size-5',
							mobileNavValue === 4 ? 'text-primary' : 'text-muted-foreground',
						)}
					>
						<span className='relative'>
							<Newspaper />
							{feedUnread > 0 && <span className='absolute -top-0.5 -right-1 size-2.5 rounded-full bg-destructive ring-2 ring-sidebar' aria-label='New activity' />}
						</span>
						Feed
					</button>
				)}

				<button
					type='button'
					onClick={() => navigate('/items')}
					className={cn(
						'flex flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors [&_svg]:size-5',
						mobileNavValue === 0 ? 'text-primary' : 'text-muted-foreground',
					)}
				>
					<GiftIcon />
					Items
				</button>

				{profile?.enable_lists && (
					<button
						type='button'
						onClick={() => navigate('/lists')}
						className={cn(
							'flex flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors [&_svg]:size-5',
							mobileNavValue === 1 ? 'text-primary' : 'text-muted-foreground',
						)}
					>
						<ClipboardList />
						Lists
					</button>
				)}

				<button
					type='button'
					onClick={() => navigate('/groups')}
					className={cn(
						'flex flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors [&_svg]:size-5',
						mobileNavValue === 2 ? 'text-primary' : 'text-muted-foreground',
					)}
				>
					<Users />
					Groups
				</button>

				<button
					type='button'
					onClick={() => navigate('/shopping')}
					className={cn(
						'flex flex-1 cursor-pointer flex-col items-center justify-center gap-0.5 text-xs font-medium transition-colors [&_svg]:size-5',
						mobileNavValue === 3 ? 'text-primary' : 'text-muted-foreground',
					)}
				>
					<ShoppingCart />
					Shopping
				</button>
			</nav>

			<WelcomeDialog />
		</div>
	);
};

export default Navigation;
