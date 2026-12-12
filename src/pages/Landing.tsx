import React from 'react';

import { Link } from 'react-router-dom';
import { ArrowRight, Baby, ClipboardList, ListChecks, Loader2, PlayCircle, ShoppingCart, Shuffle, Sparkles, Users } from 'lucide-react';

import Copyright from './Copyright';
import { GiftIcon } from '../components/SvgIcons';
import { Button } from '../components/ui/button';
import { Card } from '../components/ui/card';
import { useSnackbar } from '../lib/snackbar';
import { cn, useMediaQuery } from '../lib/utils';

function FeatureCard({ icon, iconClass, title, description }: { icon: React.ReactNode; iconClass: string; title: string; description: string }) {
	return (
		<Card className='flex items-start gap-4 p-5 transition-shadow hover:shadow-md'>
			<span className={cn('flex size-11 shrink-0 items-center justify-center rounded-xl [&_svg]:size-5', iconClass)}>{icon}</span>
			<div className='flex flex-col gap-1'>
				<p className='font-semibold'>{title}</p>
				<p className='text-sm text-muted-foreground'>{description}</p>
			</div>
		</Card>
	);
}

function YouTubeVideo({ id, title, className }: { id: string; title: string; className?: string }) {
	return (
		<div className={cn('overflow-hidden rounded-xl border border-border bg-black shadow-md', className)}>
			<iframe
				className='block size-full'
				src={`https://www.youtube-nocookie.com/embed/${id}?rel=0&playsinline=1`}
				title={title}
				loading='lazy'
				referrerPolicy='strict-origin-when-cross-origin'
				allow='encrypted-media; fullscreen; picture-in-picture; web-share'
				allowFullScreen
			/>
		</div>
	);
}

/** Starts the demo (lib/demo), which loads only when asked for. */
function useStartDemo() {
	const { enqueueSnackbar } = useSnackbar();
	const [starting, setStarting] = React.useState(false);

	const start = React.useCallback(async () => {
		setStarting(true);
		try {
			const { startDemo } = await import('../lib/demo/session');
			await startDemo(); // reloads into the demo
		} catch (error) {
			console.error('[demo]', error);
			enqueueSnackbar('The demo couldn’t start in this browser. Try another browser, or turn off private browsing.', { variant: 'error' });
			setStarting(false);
		}
	}, [enqueueSnackbar]);

	return { start, starting };
}

const DEMO_PEOPLE = [
	{ name: 'Alice', photo: 'alice' },
	{ name: 'Ben', photo: 'ben' },
	{ name: 'Carla', photo: 'carla' },
	{ name: 'Jack', photo: 'jack' },
	{ name: 'Lily', photo: 'lily' },
	{ name: 'Diego', photo: 'diego' },
];

function DemoPeople({ large, className }: { large?: boolean; className?: string }) {
	return (
		<div className={cn(large ? 'flex flex-col items-center gap-3 text-center' : 'flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3', className)}>
			<div className={cn('flex shrink-0', large ? '-space-x-4' : '-space-x-3')}>
				{DEMO_PEOPLE.map((person) => (
					<img
						key={person.photo}
						src={`/demo/thumbs/${person.photo}.jpg`}
						alt={person.name}
						title={person.name}
						loading='lazy'
						decoding='async'
						className={cn('shrink-0 rounded-full object-cover ring-2 ring-card', large ? 'size-14' : 'size-10 sm:size-11')}
					/>
				))}
			</div>
			<p className='text-sm leading-snug text-muted-foreground'>
				Meet the <span className='font-medium text-foreground'>Holiday Gift Exchange</span>
			</p>
		</div>
	);
}

function DemoSection({ onStart, starting }: { onStart: () => void; starting: boolean }) {
	return (
		<section aria-labelledby='demo-heading' className='mx-auto max-w-6xl px-4 pb-12 md:pb-16'>
			<div className='overflow-hidden rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/10 via-card to-card p-6 shadow-sm sm:p-8 md:p-10'>
				{/* Phones: one column, photos on top and the button after the text. Desktop: text on the left, photos and button on the right. */}
				<div className='grid items-center gap-5 md:grid-cols-[minmax(0,1fr)_auto] md:gap-12 lg:gap-16'>
					<div className='flex flex-col items-start gap-4'>
						<DemoPeople className='md:hidden' />
						<span className='inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-medium text-primary'>
							<PlayCircle className='size-3.5' />
							Interactive demo
						</span>
						<h2 id='demo-heading' className='text-2xl font-bold tracking-tight text-balance md:text-3xl'>
							Take it for a spin
						</h2>
						<p className='max-w-2xl text-muted-foreground'>
							Explore a sample family’s wishlists, claim a gift without spoiling the surprise, and draw names for Secret Santa. Nothing is saved unless you create an account,
							and if you do, everything you added comes with you.
						</p>
					</div>

					<div className='flex flex-col items-start gap-4 md:items-center md:rounded-xl md:bg-background/60 md:p-6 md:ring-1 md:ring-border'>
						<DemoPeople large className='hidden md:flex' />
						<Button size='lg' className='w-full sm:w-auto md:w-full' loading={starting} onClick={onStart}>
							{!starting && <PlayCircle />}
							Start the demo
						</Button>
						<p className='text-xs text-muted-foreground md:text-center'>No sign-up needed. Works on your phone, too.</p>
					</div>
				</div>
			</div>
		</section>
	);
}

// Touch screens with a phone-sized short side. Checking both sides keeps the answer the same when a phone is rotated, so the video isn't swapped while it plays.
const PHONE_QUERY = '(pointer: coarse) and (max-width: 599.95px), (pointer: coarse) and (max-height: 599.95px)';

function Landing() {
	const isPhone = useMediaQuery(PHONE_QUERY);
	const demo = useStartDemo();

	return (
		<div className='min-h-dvh bg-background'>
			{/* Top nav */}
			<header className='sticky top-0 z-40 border-b border-border bg-background/80 pt-[var(--sat)] pr-[var(--sar)] pl-[var(--sal)] backdrop-blur-sm'>
				<div className='mx-auto flex h-16 max-w-6xl items-center justify-between px-4'>
					<Link to='/' className='flex items-center gap-2'>
						<GiftIcon className='size-7 text-primary' />
						<span className='text-xl font-semibold tracking-tight'>Giftamizer</span>
					</Link>
					<div className='flex items-center gap-2'>
						<Button variant='ghost' asChild>
							<Link to='/signin'>Sign In</Link>
						</Button>
						<Button asChild>
							<Link to='/signup'>Get Started</Link>
						</Button>
					</div>
				</div>
			</header>

			{/* Hero */}
			<section className='relative overflow-hidden'>
				<div className='pointer-events-none absolute inset-0 bg-gradient-to-b from-primary/10 via-transparent to-transparent' />
				<div className='relative mx-auto grid max-w-6xl gap-12 px-4 py-16 md:grid-cols-2 md:py-24'>
					<div className='flex flex-col items-start justify-center gap-5'>
						<span className='inline-flex items-center gap-1.5 rounded-full border border-primary/25 bg-primary/10 px-3 py-1 text-xs font-medium text-primary'>
							<Sparkles className='size-3.5' />
							Your personal gift registry
						</span>
						<h1 className='text-4xl font-bold tracking-tight text-balance md:text-5xl'>
							An easier way to <span className='text-primary'>organize your gifts</span>.
						</h1>
						<p className='max-w-md text-lg text-muted-foreground'>Build your wishlist, share it with friends and family, and never receive a duplicate gift again.</p>
						<div className='mt-2 flex items-center gap-3'>
							<Button size='lg' asChild>
								<Link to='/signup'>Get Started</Link>
							</Button>
							<Button size='lg' variant='outline' asChild>
								<Link to='/signin'>Sign In</Link>
							</Button>
						</div>
						<button
							type='button'
							onClick={demo.start}
							disabled={demo.starting}
							className='group -mt-2 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg text-sm font-medium text-primary underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-default disabled:opacity-60'
						>
							{demo.starting ? <Loader2 className='size-4 animate-spin' aria-hidden /> : <PlayCircle className='size-4' aria-hidden />}
							Try the demo, no account needed
							<ArrowRight className='size-4 transition-transform group-hover:translate-x-0.5' aria-hidden />
						</button>
					</div>

					<div className='grid content-center gap-4 sm:grid-cols-2'>
						<FeatureCard icon={<GiftIcon />} iconClass='bg-primary/10 text-primary' title='Items' description={`Add anything you'd like to receive.`} />
						<FeatureCard icon={<Users />} iconClass='bg-rose-500/10 text-rose-600 dark:text-rose-400' title='Groups' description='Share your lists with all your friends and family.' />
						<FeatureCard icon={<ClipboardList />} iconClass='bg-sky-500/10 text-sky-600 dark:text-sky-400' title='Lists' description='Create collections of items to share with groups or friends.' />
						<FeatureCard icon={<ShoppingCart />} iconClass='bg-festive/15 text-amber-600 dark:text-festive' title='Shopping List' description='Giftamizer automatically creates your shopping list.' />
					</div>
				</div>
			</section>

			{/* Demo */}
			<DemoSection onStart={demo.start} starting={demo.starting} />

			{/* Pitch */}
			<section className='mx-auto max-w-3xl px-4 py-16 text-center'>
				<h2 className='mb-6 text-3xl font-bold tracking-tight'>Giving just got a whole lot better.</h2>
				<p className='text-muted-foreground'>
					Want to receive gifts that you know you will love? Giftamizer is the perfect answer. It's your very own personal gift registry. Whether you're online or in-store, you can add
					anything you'd like to receive - from your favourite bottle of wine or perfect pair of shoes to a new mountain bike or weekend away. Share with your friends or family and invite
					them to share with you!
				</p>
				{/* The Short on phones, the landscape video everywhere else */}
				{isPhone ? (
					<YouTubeVideo key='short' id='8VP9u40YHXE' title='Never Get a Duplicate Gift Again' className='mx-auto mt-10 aspect-[9/16] w-full max-w-80' />
				) : (
					<YouTubeVideo key='video' id='1qkf98fRIek' title='Gift Giving, Sorted: Shared Wishlists & Secret Santa' className='mt-10 aspect-video w-full' />
				)}
			</section>

			{/* Features */}
			<section className='mx-auto max-w-6xl px-4 pb-20'>
				<h2 className='mb-2 text-center text-2xl font-bold tracking-tight'>Features</h2>
				<div className='mx-auto mb-8 h-px w-24 bg-primary' />
				<div className='grid gap-4 md:grid-cols-2'>
					<FeatureCard
						icon={<Sparkles />}
						iconClass='bg-primary/10 text-primary'
						title='Easily Add Gifts'
						description='Just copy-paste a link to automatically import the item details straight into Giftamizer.'
					/>
					<FeatureCard
						icon={<Shuffle />}
						iconClass='bg-rose-500/10 text-rose-600 dark:text-rose-400'
						title='Secret Santa'
						description={`Draw names for your Secret Santa gift exchange! Even add exclusions for who shouldn't draw whom.`}
					/>
					<FeatureCard
						icon={<ListChecks />}
						iconClass='bg-sky-500/10 text-sky-600 dark:text-sky-400'
						title='Planning'
						description='Your family and friends can mark gifts as reserved. No more accidental duplicate gifts.'
					/>
					<FeatureCard
						icon={<Baby />}
						iconClass='bg-festive/15 text-amber-600 dark:text-festive'
						title='Do you have kids?'
						description='No need to create multiple accounts for your children or pets. Manage them all directly from one account.'
					/>
				</div>
			</section>

			<div className='border-t border-border'>
				<Copyright />
			</div>
		</div>
	);
}

export default Landing;
