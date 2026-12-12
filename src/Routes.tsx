import React from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useSearchParams } from 'react-router-dom';

// Google Analytics
import ReactGA from 'react-ga4';

import { useSnackbar } from './lib/snackbar';
import { APP_SCROLL_ID, safeRedirect } from './lib/utils';
import { useGetProfile, useGetSystem, useRealtime, useSupabase } from './lib/useSupabase';

import { Backdrop } from './components/ui/spinner';

import Landing from './pages/Landing';
import SignIn from './pages/SignIn';
import SignUp from './pages/SignUp';
import GroupInvite from './pages/GroupInvite';
import UpdatePassword from './pages/UpdatePassword';
import Navigation from './components/Navigation';
import TermsGate from './components/TermsGate';
import DemoImportGate from './components/DemoImportGate';

import Items from './pages/Items';
import Feed from './pages/Feed';
import Lists from './pages/Lists';
import Groups from './pages/Groups';
import Group from './pages/Group';
import PrivacyPolicy from './pages/PrivacyPolicy';
import TermsConditions from './pages/TermsConditions';
import Member from './pages/Member';
import ListItems from './pages/ListItems';
import { ProfileType, UserRoles } from './lib/useSupabase/types';
import ShoppingList from './pages/ShoppingList';
import ItemArchive from './pages/ItemArchive';
import ItemsTrash from './pages/ItemsTrash';
import Support from './pages/Support';
import Account from './pages/Account';

export default function AppRoutes() {
	const location = useLocation();
	const { enqueueSnackbar } = useSnackbar();

	let [searchParams] = useSearchParams();
	const redirectTo = searchParams.get('redirectTo');

	const { user, client } = useSupabase();

	const [home, setHome] = React.useState('/');

	React.useEffect(() => {
		// ReactGA.pageview(window.location.pathname + window.location.search);
		// path only: the query string can carry tokens or other private values
		ReactGA.send({ hitType: 'pageview', page: window.location.pathname });
	}, []);

	// Reset scroll when the page path changes. Hash changes (used for dialogs)
	// and query-string changes intentionally keep the current scroll position.
	React.useEffect(() => {
		window.scrollTo(0, 0);
		document.getElementById(APP_SCROLL_ID)?.scrollTo(0, 0);
	}, [location.pathname]);

	React.useEffect(() => {
		if (location.hash.startsWith('#message=')) {
			// decodeURI(location.hash);
			enqueueSnackbar(location.hash.replace('#message=', '').replaceAll('+', ' '), {
				variant: 'info',
			});
		}
	}, [enqueueSnackbar, location.hash]);

	React.useEffect(() => {
		const getHomePage = async () => {
			const { data, error } = await client.from('profiles').select('home').eq('user_id', user.id).single();
			if (error) throw error;
			var profile = data as unknown as ProfileType;

			setHome(profile.home);
		};
		if (user?.id) {
			getHomePage();
		}
	}, [client, user]);

	return (
		<>
			{user === undefined ? (
				<Backdrop open={true} />
			) : (
				<Routes>
						<Route
							path='/'
							element={
								user ? (
									home === '/' ? (
										<ProtectedRoute>
											<Items />
										</ProtectedRoute>
									) : (
										<HomeRedirect to={home} />
									)
								) : (
									<Landing />
								)
							}
						/>

						<Route
							path='/items'
							element={
								user ? (
									<ProtectedRoute>
										<Items />
									</ProtectedRoute>
								) : (
									<Landing />
								)
							}
						/>

						<Route
							path='/feed'
							element={
								user ? (
									<ProtectedRoute>
										<Feed />
									</ProtectedRoute>
								) : (
									<Landing />
								)
							}
						/>

						<Route path='/policy' element={<PrivacyPolicy />} />
						<Route path='/terms' element={<TermsConditions />} />

						<Route
							path='/signin'
							element={
								user ? (
									<Navigate to={safeRedirect(redirectTo)} />
								) : (
									<MaintenanceProvider>
										<SignIn />
									</MaintenanceProvider>
								)
							}
						/>
						<Route
							path='/signup'
							element={
								user ? (
									<Navigate to={safeRedirect(redirectTo)} />
								) : (
									<MaintenanceProvider>
										<SignUp />
									</MaintenanceProvider>
								)
							}
						/>
						<Route
							path='/recover'
							element={
								// a signed-in user (old reset emails return with a session) or a reset email's
								// token_hash, which UpdatePassword exchanges for a session
								(user || searchParams.has('token_hash')) && (
									<MaintenanceProvider>
										<UpdatePassword />
									</MaintenanceProvider>
								)
							}
						/>

						<Route path='/gift' element={<Navigate to={safeRedirect(redirectTo)} />} />

						<Route
							path='/Items'
							element={
								<ProtectedRoute>
									<Lists />
								</ProtectedRoute>
							}
						/>

						<Route
							path='/lists'
							element={
								<ProtectedRoute>
									<Lists />
								</ProtectedRoute>
							}
						/>

						<Route
							path={`/lists/:list`}
							element={
								<ProtectedRoute>
									<ListItems />
								</ProtectedRoute>
							}
						/>

						<Route
							path='/groups'
							element={
								<ProtectedRoute>
									<Groups />
								</ProtectedRoute>
							}
						/>
						<Route
							path={`/groups/:group`}
							element={
								<ProtectedRoute>
									<Group />
								</ProtectedRoute>
							}
						/>
						<Route
							path={`/groups/:group/:user`}
							element={
								<ProtectedRoute>
									<Member />
								</ProtectedRoute>
							}
						/>
						<Route
							path={`/group-invite/:group`}
							element={
								<MaintenanceProvider>
									<GroupInvite />
								</MaintenanceProvider>
							}
						/>

						<Route
							path='/shopping'
							element={
								<ProtectedRoute>
									<ShoppingList />
								</ProtectedRoute>
							}
						/>
						<Route
							path='/archive'
							element={
								<ProtectedRoute>
									<ItemArchive />
								</ProtectedRoute>
							}
						/>
						<Route
							path='/trash'
							element={
								<ProtectedRoute>
									<ItemsTrash />
								</ProtectedRoute>
							}
						/>

						<Route
							path='/support'
							element={
								<ProtectedRoute>
									<Support />
								</ProtectedRoute>
							}
						/>

						<Route
							path='/account'
							element={
								<ProtectedRoute>
									<Account />
								</ProtectedRoute>
							}
						/>

						<Route
							path='*'
							element={
								user ? (
									<ProtectedRoute>
										<p className='mt-24 text-center text-xl font-medium'>Page not found!</p>
									</ProtectedRoute>
								) : (
									<>
										<p className='mt-24 mb-2 text-center text-xl font-medium'>Page not found!</p>

										<p className='text-center text-sm'>
											<Link to='/groups' className='text-primary underline-offset-4 hover:underline'>
												Go Back
											</Link>
										</p>
									</>
								)
							}
						/>
					</Routes>
			)}
		</>
	);
}

const ProtectedRoute: React.FC<{ children: React.JSX.Element }> = ({ children }) => {
	const { user } = useSupabase();

	const { data: profile } = useGetProfile();
	const { data: system, refetch: refetchSystem } = useGetSystem();

	useRealtime({ table: 'system' }, () => {
		refetchSystem();
	});

	if (!user) {
		// user is not authenticated
		return <Navigate to={`/signin?redirectTo=${encodeURIComponent(`${window.location.pathname}${window.location.search}${window.location.hash}`)}`} />;
	}

	return system?.maintenance && !profile?.roles?.roles.includes(UserRoles.admin) ? (
		<MaintenanceMessage />
	) : (
		<>
			<Navigation children={children} />
			<TermsGate />
			<DemoImportGate />
		</>
	);
};

const MaintenanceProvider: React.FC<{ children: React.JSX.Element }> = ({ children }) => {
	const { data: system, refetch: refetchSystem } = useGetSystem();

	useRealtime({ table: 'system' }, () => {
		refetchSystem();
	});

	return system?.maintenance ? <MaintenanceMessage /> : children;
};

function MaintenanceMessage() {
	return (
		<div className='mx-auto mt-16 flex max-w-2xl flex-col gap-3 px-8'>
			<h1 className='text-4xl font-bold tracking-tight'>We'll be back soon!</h1>
			<p className='text-xl text-muted-foreground'>Sorry for the inconvenience but we're performing some maintenance at the moment. We'll be back online shortly!</p>
			<p className='ml-3 text-xl text-muted-foreground'>— Development Team</p>
		</div>
	);
}

export function getParamsFromUrl(url: string) {
	url = decodeURI(url);
	if (typeof url === 'string') {
		let params = url.split('?');
		let eachParamsArr = params[1].split('&');
		let obj: any = {};
		if (eachParamsArr && eachParamsArr.length) {
			eachParamsArr.forEach((param) => {
				let keyValuePair = param.split('=');
				let key = keyValuePair[0];
				let value = keyValuePair[1];
				obj[key] = value;
			});
		}
		return obj;
	}
}

/**
 * Sends "/" to the person's chosen home page. Checks the address when it runs rather than when it was
 * rendered: a link that opened the app may already have moved it elsewhere (same guard as Navigation's).
 */
function HomeRedirect({ to }: { to: string }) {
	const navigate = useNavigate();
	React.useEffect(() => {
		if (window.location.pathname === '/') navigate(to, { replace: true });
	}, [navigate, to]);
	return null;
}
