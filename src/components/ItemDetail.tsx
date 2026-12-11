import React from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { Share } from '@capacitor/share';

import { Check, ExternalLink, Heart, Link2, Share2, X } from 'lucide-react';

import ItemStatus from './ItemStatus';
import SafetyMenu from './SafetyMenu';

import { ExtractDomain, StandardizeURL } from '../lib/useSupabase';
import { ItemType, MemberItemType } from '../lib/useSupabase/types';
import { useSnackbar } from '../lib/snackbar';
import { externalLinkProps } from '../lib/externalLink';
import { isNative, shareOrigin } from '../lib/platform';
import { cn } from '../lib/utils';

import { Button } from './ui/button';
import { Dialog, DialogClose, DialogContent, DialogTitle } from './ui/dialog';
import { SimpleTooltip } from './ui/tooltip';
import { UserAvatar } from './ui/avatar';
import { StorageImage } from './ui/storage-image';
import { ImageCarousel } from './ui/image-carousel';

/** Search param that holds the open item, so the address can be copied or shared and reopens it. */
export const ITEM_DETAIL_PARAM = 'item';

/** History state marking an entry pushed by opening the dialog, so closing it can step back instead of piling up entries. */
type DetailState = { itemDetail?: boolean } | null;

/** Open the detail dialog for an item on the current page (the page must render <ItemDetailDialog>). */
export function useOpenItemDetail() {
	const [, setSearchParams] = useSearchParams();

	return React.useCallback(
		(itemId: string) =>
			setSearchParams(
				(params) => {
					params.set(ITEM_DETAIL_PARAM, itemId);
					return params;
				},
				{ state: { itemDetail: true } satisfies DetailState }
			),
		[setSearchParams]
	);
}

/** Who an item belongs to, as shown on it. Child lists surface under the list's own name and avatar, not the managing parent's. */
export function getItemOwner(item: ItemType | MemberItemType) {
	const ownerList = 'profile' in item ? item.items_lists?.[0]?.lists : undefined;
	const ownerProfile = 'profile' in item ? item.profile : undefined;

	return {
		/** Name on the item, or undefined when the item doesn't carry its owner (a member's page). */
		name: (ownerList?.child_list ? ownerList.name : ownerProfile ? `${ownerProfile.first_name} ${ownerProfile.last_name}` : undefined) as string | undefined,
		image: ((ownerList?.child_list ? ownerList.image : ownerProfile?.image) ?? '/defaultAvatar.png') as string,
		/** The person behind it, for Report / Block. */
		person: ownerProfile ? `${ownerProfile.first_name} ${ownerProfile.last_name}`.trim() : undefined,
	};
}

export interface ItemDetailDialogProps {
	/** Every item the page can show, including ones a filter hides, so a shared link still opens them. */
	items: MemberItemType[] | undefined;
	/** The items are still loading: an unknown id isn't reported as gone yet. */
	isLoading?: boolean;
	/** The group the items are seen in, for reports. */
	groupId?: string;
	/** Who owns the items, when they don't carry their owner's profile (a member's page). */
	ownerPersonName?: string;
	/**
	 * Path (with search) that opens this item for someone else. Defaults to the current page.
	 * Return undefined to fall back to the default.
	 */
	getSharePath?: (item: MemberItemType) => string | undefined;
}

/**
 * Full view of someone else's item: every image, the whole description, all links and its claim
 * status. Driven by `?item=<id>` on the page, so the address can be copied or shared and opens
 * straight to the item.
 */
export default function ItemDetailDialog({ items, isLoading, groupId, ownerPersonName, getSharePath }: ItemDetailDialogProps) {
	const { enqueueSnackbar } = useSnackbar();
	const location = useLocation();
	const navigate = useNavigate();
	const [searchParams, setSearchParams] = useSearchParams();

	const itemId = searchParams.get(ITEM_DETAIL_PARAM);
	const found = itemId ? items?.find((i) => i.id === itemId && !i.archived && !i.deleted) : undefined;

	// Keep showing the last item while the dialog animates closed.
	const [shown, setShown] = React.useState<MemberItemType | undefined>(found);
	React.useEffect(() => {
		if (found) setShown(found);
	}, [found]);

	const close = React.useCallback(() => {
		if ((location.state as DetailState)?.itemDetail) navigate(-1);
		else
			setSearchParams(
				(params) => {
					params.delete(ITEM_DETAIL_PARAM);
					return params;
				},
				{ replace: true }
			);
	}, [location.state, navigate, setSearchParams]);

	// A link to an item that was removed, unshared or isn't visible to you.
	React.useEffect(() => {
		if (itemId && !isLoading && items && !found) {
			enqueueSnackbar('That gift isn’t available anymore.', { variant: 'info' });
			close();
		}
	}, [itemId, isLoading, items, found, enqueueSnackbar, close]);

	return (
		<Dialog
			open={!!found}
			onOpenChange={(open) => {
				if (!open) close();
			}}
		>
			{shown && (
				<DialogContent fullScreenOnMobile hideCloseButton aria-describedby={undefined} className='gap-0 p-0'>
					<ItemDetailBody
						key={shown.id}
						item={shown}
						groupId={groupId}
						ownerPersonName={ownerPersonName}
						sharePath={getSharePath?.(shown) ?? `${location.pathname}?${ITEM_DETAIL_PARAM}=${encodeURIComponent(shown.id)}`}
					/>
				</DialogContent>
			)}
		</Dialog>
	);
}

interface ItemDetailBodyProps {
	item: MemberItemType;
	groupId?: string;
	ownerPersonName?: string;
	sharePath: string;
}
function ItemDetailBody({ item, groupId, ownerPersonName, sharePath }: ItemDetailBodyProps) {
	const { enqueueSnackbar } = useSnackbar();

	const images = (item.images ?? []).filter((img) => img.url);
	const [imageIndex, setImageIndex] = React.useState(0);

	const [claimError, setClaimError] = React.useState<string | undefined>();

	const owner = getItemOwner(item);
	const ownerName = owner.name ?? ownerPersonName;

	const shareUrl = `${shareOrigin}${sharePath}`;
	const canShare = isNative || typeof navigator.share === 'function';

	const [copied, setCopied] = React.useState(false);
	React.useEffect(() => {
		if (!copied) return;
		const timer = setTimeout(() => setCopied(false), 2000);
		return () => clearTimeout(timer);
	}, [copied]);

	const handleCopy = async () => {
		try {
			await navigator.clipboard.writeText(shareUrl);
			setCopied(true);
			enqueueSnackbar('Link copied', { variant: 'success' });
		} catch {
			enqueueSnackbar('Unable to copy the link on this device.', { variant: 'error' });
		}
	};

	const handleShare = async () => {
		const text = ownerName ? `${item.name} from ${ownerName}’s Giftamizer list` : item.name;
		try {
			if (isNative) await Share.share({ url: shareUrl, title: item.name, text, dialogTitle: 'Share gift' });
			else await navigator.share({ url: shareUrl, title: item.name, text });
		} catch (error) {
			// closing the share sheet rejects with a different message on each platform
			if (/cancel|abort|dismiss/i.test(String(error))) return;
			enqueueSnackbar(`Unable to share this gift. ${error}`, { variant: 'error' });
		}
	};

	return (
		<>
			{images.length > 0 ? (
				<ImageCarousel
					images={images}
					index={imageIndex}
					onIndexChange={setImageIndex}
					alt={item.name}
					className='shrink-0 bg-muted'
					imageClassName='mx-auto max-h-[50dvh] object-contain'
				>
					<DialogClose className='absolute top-3 right-3 cursor-pointer rounded-full bg-black/50 p-1.5 text-white transition-colors outline-none hover:bg-black/70 focus-visible:ring-2 focus-visible:ring-white/70'>
						<X className='size-4' />
						<span className='sr-only'>Close</span>
					</DialogClose>
				</ImageCarousel>
			) : (
				<DialogClose className='absolute top-4 right-4 cursor-pointer rounded-md p-1 text-muted-foreground opacity-70 transition-opacity outline-none hover:opacity-100 focus-visible:ring-2 focus-visible:ring-ring/50'>
					<X className='size-4' />
					<span className='sr-only'>Close</span>
				</DialogClose>
			)}

			{/* pb-1 leaves room for the selected ring, which the horizontal scroll would otherwise clip */}
			{images.length > 1 && (
				<div className='flex shrink-0 gap-2 overflow-x-auto px-6 pt-4 pb-1'>
					{images.map((img, i) => (
						<button
							key={img.id}
							type='button'
							aria-label={`Show image ${i + 1}`}
							aria-current={i === imageIndex || undefined}
							onClick={() => setImageIndex(i)}
							className={cn(
								'size-14 shrink-0 cursor-pointer overflow-hidden rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
								i === imageIndex ? 'ring-2 ring-primary' : 'opacity-60 hover:opacity-100'
							)}
						>
							<StorageImage src={img.url!} alt='' loading='lazy' decoding='async' className='size-full object-cover' />
						</button>
					))}
				</div>
			)}

			<div className={cn('flex flex-col gap-4 p-6', images.length === 0 && 'pr-12')}>
				<div className='flex flex-col gap-2'>
					{ownerName && (
						<div className='flex items-center gap-1.5 text-sm font-medium text-muted-foreground'>
							<UserAvatar alt={ownerName} src={owner.image} className='size-6' />
							<span className='truncate'>{ownerName}</span>
						</div>
					)}

					<div className='flex items-start gap-2'>
						<DialogTitle className='min-w-0 text-xl leading-snug break-words'>{item.name}</DialogTitle>

						{item.favorite && (
							<SimpleTooltip title='Favorite'>
								<span role='img' aria-label='Favorite' className='flex shrink-0 pt-1'>
									<Heart className='size-5 fill-current text-festive' />
								</span>
							</SimpleTooltip>
						)}
					</div>
				</div>

				{item.description && <p className='text-sm break-words whitespace-pre-wrap text-muted-foreground'>{item.description}</p>}

				{(item.custom_fields?.length ?? 0) > 0 && (
					<dl className='grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm'>
						{item.custom_fields?.map((c) => (
							<React.Fragment key={c.id}>
								<dt className='text-muted-foreground'>{c.name}</dt>
								<dd className='min-w-0 font-medium break-words'>{c.value}</dd>
							</React.Fragment>
						))}
					</dl>
				)}

				{(item.links?.length ?? 0) > 0 && (
					<div className='flex flex-col gap-2'>
						{item.links?.map((link, i) => (
							<a
								key={`${item.id}-link-${i}`}
								{...externalLinkProps(StandardizeURL(link))}
								className='flex h-10 items-center gap-2 rounded-lg border border-border px-3 text-sm font-medium transition-colors outline-none hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring/50'
							>
								<ExternalLink className='size-4 shrink-0 text-muted-foreground' />
								<span className='truncate'>{item.domains?.[i] ?? ExtractDomain(link)}</span>
							</a>
						))}
					</div>
				)}

				<div className='flex flex-col gap-2'>
					<div className='flex flex-wrap items-center gap-2'>
						<ItemStatus index={0} item={item} claimError={claimError} setClaimError={setClaimError} />

						<div className='ml-auto flex items-center gap-1'>
							<SimpleTooltip title={copied ? 'Copied' : 'Copy link'}>
								<Button variant='ghost' size='icon' aria-label='Copy link' onClick={handleCopy}>
									{copied ? <Check className='text-status-available' /> : <Link2 />}
								</Button>
							</SimpleTooltip>

							{canShare && (
								<SimpleTooltip title='Share'>
									<Button variant='ghost' size='icon' aria-label='Share' onClick={handleShare}>
										<Share2 />
									</Button>
								</SimpleTooltip>
							)}

							<SafetyMenu
								reports={[{ type: 'item', id: item.id, userId: item.user_id, groupId, name: item.name, label: 'Report item' }]}
								person={{ id: item.user_id, name: owner.person || ownerPersonName || 'this person' }}
							/>
						</div>
					</div>

					{claimError && <p className='text-sm text-destructive'>{claimError}</p>}
				</div>
			</div>
		</>
	);
}
