import React from 'react';
import { useOnline } from '../lib/connectivity';
import { useNavigate, useLocation } from 'react-router-dom';

import { useSnackbar } from '../lib/snackbar';

import { Link2, Plus, ShoppingCart, Trash2 } from 'lucide-react';

import { useSupabase, useCreateItem, useGetProfile, ExtractURLFromText } from '../lib/useSupabase';
import { cleanCustomFields, hasIncompleteCustomFields, isCustomFieldIncomplete, nextCustomFieldId } from '../lib/customFields';
import { CustomField, ItemImageDraft, ListType, Profile } from '../lib/useSupabase/types';

import ListSelector from './ListSelector';
import ItemImagesInput, { MAX_ITEM_IMAGES, useRemoteImageImport } from './ItemImagesInput';
import UserSearchSingle from './UserSearchSingle';
import { Tip } from './onboarding/Tip';

import { cn } from '../lib/utils';
import { Button } from './ui/button';
import { Collapse } from './ui/collapse';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog';
import { FormField } from './ui/form-field';
import { Input } from './ui/input';
import { LinearProgress } from './ui/spinner';
import { SimpleTooltip } from './ui/tooltip';
import { StorageImage } from './ui/storage-image';
import { errorMessage } from '../lib/contentFilter';

interface ItemCreateProps {
	/** Lists preselected when the dialog opens: the current list, or every list shared with a group. */
	defaultLists?: ListType[];
	shoppingItem?: boolean;
}
export default function ItemCreate({ defaultLists, shoppingItem }: ItemCreateProps) {
	const { enqueueSnackbar } = useSnackbar();
	const navigate = useNavigate();
	const location = useLocation();

	const open = location.hash === '#create-item';
	const online = useOnline();
	const handledShare = React.useRef<string | null>(null);

	const [images, setImages] = React.useState<ItemImageDraft[]>([]);
	const [availableImages, setAvailableImages] = React.useState<string[]>([]);
	const importRemoteImage = useRemoteImageImport(setImages);
	const [name, setName] = React.useState('');
	const [description, setDescription] = React.useState('');
	const [links, setLinks] = React.useState<string[]>(['']);
	const [customFields, setCustomFields] = React.useState<CustomField[]>([]);
	const [lists, setLists] = React.useState<ListType[]>(defaultLists ?? []);

	// Re-seed each time the dialog opens: the page can switch lists without
	// remounting this component, and a group's shared lists may load after it
	// mounted. Only on open, so a refetch can't reset the user's picks.
	const wasOpen = React.useRef(false);
	React.useEffect(() => {
		if (open && !wasOpen.current) setLists(defaultLists ?? []);
		wasOpen.current = open;
	}, [open, defaultLists]);

	const [selectedUser, setSelectedUser] = React.useState<Profile>();

	const { client } = useSupabase();
	const { data: profile } = useGetProfile();
	const createItem = useCreateItem();

	const handleCreate = async () => {
		createItem
			.mutateAsync({
				images: images,
				name: name.trim(),
				description: description,
				links: links.map((l) => l.trim()).filter((l) => l.trim().length !== 0),
				custom_fields: cleanCustomFields(customFields),
				newLists: profile?.enable_lists ? lists : [],
				shopping_item: selectedUser?.user_id ?? null,
			})
			.then(() => {
				handleClose();
			})
			.catch((err) => {
				enqueueSnackbar(`Unable to create item! ${errorMessage(err)}`, { variant: 'error' });
			});
	};

	const handleClose = async () => {
		setImages([]);
		setAvailableImages([]);

		setName('');
		setDescription('');
		setLinks(['']);
		setCustomFields([]);
		setLists(defaultLists ?? []);

		setSelectedUser(undefined);
		handledShare.current = null; // sharing the same link again should work

		navigate('#'); // close dialog
	};

	const [metaLoading, setMetaloading] = React.useState(false);
	const getUrlMetadata = async (url: string) => {
		const { data, error } = await client.functions.invoke('url-metadata', {
			body: {
				url: url,
			},
		});

		if (error) {
			console.log(error);
			enqueueSnackbar(`Unable to get metadata.`, {
				variant: 'error',
			});
			setMetaloading(false);
		} else {
			if (data?.title) setName(data?.title);
			if (data?.description) setDescription(data?.description);
			if (data?.images) {
				// Only auto-add the top scraped image if the user hasn't already picked any.
				if (data.images[0]) importRemoteImage(data.images[0], { onlyIfEmpty: true, silent: true });
				setAvailableImages(data?.images);
			}

			if (data?.price) {
				setCustomFields([
					...customFields,
					{
						id: nextCustomFieldId(customFields),
						name: 'Price',
						value: data.price,
					},
				]);
			}

			setMetaloading(false);
		}
	};

	// A link shared to the app from another one arrives as /items?shareUrl=...#create-item
	// (NativeBridge). Fill the link in, fetch its details, then drop the params from the address.
	const searchParams = new URLSearchParams(location.search);
	const shareUrl = searchParams.get('shareUrl');
	const shareTitle = searchParams.get('shareTitle');
	React.useEffect(() => {
		if (!open || !shareUrl || handledShare.current === shareUrl) return;
		handledShare.current = shareUrl;

		setLinks([shareUrl]);
		if (shareTitle) setName(shareTitle);
		setMetaloading(true);
		getUrlMetadata(shareUrl);
		navigate(`${location.pathname}#create-item`, { replace: true });
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open, shareUrl]);

	return (
		<>
			<button
				type='button'
				aria-label={shoppingItem ? 'Add shopping item' : 'Add item'}
				disabled={!online}
				onClick={() => navigate('#create-item')}
				className={cn(
					'fixed right-[max(0.5rem,var(--sar))] bottom-[calc(5rem+var(--sab))] z-30 flex size-14 cursor-pointer items-center justify-center rounded-2xl bg-primary text-primary-foreground shadow-lg disabled:pointer-events-none disabled:opacity-40 transition-all outline-none',
					'hover:bg-primary-hover hover:shadow-xl focus-visible:ring-2 focus-visible:ring-ring/50 active:scale-95 md:right-4 md:bottom-4'
				)}
			>
				{shoppingItem ? <ShoppingCart className='size-6' /> : <Plus className='size-7' />}
			</button>

			<Dialog
				open={open}
				onOpenChange={(next) => {
					if (!next) handleClose();
				}}
			>
				<DialogContent fullScreenOnMobile>
					<DialogHeader>
						<DialogTitle>Create Item</DialogTitle>
						<DialogDescription>
							{shoppingItem
								? `Add items you plan on getting for other people even if they don't have it on their list.`
								: `Add items you'd love to receive, whether it's your favorite products, experiences, or anything else you desire.`}
						</DialogDescription>
					</DialogHeader>

					<div className='flex flex-col gap-4'>
						<Tip id='tip_item_link' title='Got a link? Skip the typing.'>
							<p>Paste a store link into the URL field and we’ll fill in the name, photo and price for you.</p>
						</Tip>

						<ItemImagesInput value={images} onChange={setImages} />

						<Collapse in={availableImages.length > 0}>
							<div className='flex gap-2 overflow-x-auto py-1'>
								{availableImages.map((img, index) => {
									const added = images.some((i) => i.source === img);
									return (
										<SimpleTooltip key={index} title={added ? 'Already added' : 'Add this image'}>
											<button
												type='button'
												onClick={() => {
													if (added || images.length >= MAX_ITEM_IMAGES) return;
													importRemoteImage(img);
												}}
												className={cn(
													'size-[100px] shrink-0 cursor-pointer overflow-hidden rounded-full border-2 transition-colors',
													added ? 'border-primary' : 'border-border hover:border-primary/60'
												)}
											>
												<StorageImage src={img} alt={`Image-${index}`} className='size-full object-cover' />
											</button>
										</SimpleTooltip>
									);
								})}
							</div>
						</Collapse>

						{shoppingItem && <UserSearchSingle selectedUser={selectedUser} setSelectedUser={setSelectedUser} label='Gift For' required />}

						<FormField label='Name' required>
							<Input required value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
						</FormField>

						<FormField label='Description'>
							<Input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={250} />
						</FormField>

						{links.map((link, index) => (
							<div key={index}>
								<FormField label='URL'>
									<div className='relative'>
										<Input
											value={link}
											maxLength={2000}
											className='pr-10'
											onChange={(e) => {
												let value = e.target.value;
												let extractedUrl = ExtractURLFromText(value)[0] ?? '';

												setLinks(links.map((l, i) => (i === index ? value : l)));

												// @ts-ignore
												if (e.nativeEvent.inputType === 'insertFromPaste' && index === 0 && extractedUrl.startsWith('http')) {
													setLinks(links.map((l, i) => (i === index ? extractedUrl : l)));

													setMetaloading(true);
													getUrlMetadata(extractedUrl);
												}
											}}
										/>
										<SimpleTooltip title={index === 0 ? 'Add another URL' : 'Remove URL'} side='left'>
											<button
												type='button'
												onClick={() => {
													if (index === 0) {
														setLinks([...links, '']);
													} else {
														setLinks(links.filter((l, i) => i !== index));
													}
												}}
												disabled={links.length === 5 && index === 0}
												className='absolute top-1/2 right-1.5 -translate-y-1/2 cursor-pointer rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground disabled:pointer-events-none disabled:opacity-40'
											>
												{index === 0 ? <Link2 className='size-4' /> : <Trash2 className='size-4' />}
											</button>
										</SimpleTooltip>
									</div>
								</FormField>
								{index === 0 && metaLoading && <LinearProgress className='mt-1' />}
							</div>
						))}

						{customFields.map((field, index) => (
							<div key={field.id} className='grid grid-cols-12 gap-3'>
								<FormField label={`Custom Field ${index + 1}`} className='col-span-5' error={isCustomFieldIncomplete(field) && field.name.trim().length === 0}>
									<Input
										value={field.name}
										aria-invalid={isCustomFieldIncomplete(field) && field.name.trim().length === 0}
										maxLength={25}
										onChange={(e) => {
											setCustomFields(customFields.map((f, i) => (f.id === field.id ? { ...f, name: e.target.value } : f)));
										}}
									/>
								</FormField>

								<FormField label='Value' className='col-span-7' error={isCustomFieldIncomplete(field) && field.value.trim().length === 0}>
									<div className='relative'>
										<Input
											value={field.value}
											aria-invalid={isCustomFieldIncomplete(field) && field.value.trim().length === 0}
											maxLength={50}
											className='pr-10'
											onChange={(e) => {
												setCustomFields(customFields.map((f, i) => (f.id === field.id ? { ...f, value: e.target.value } : f)));
											}}
										/>
										<SimpleTooltip title='Remove Field' side='left'>
											<button
												type='button'
												onClick={() => {
													setCustomFields(customFields.filter((f) => f.id !== field.id));
												}}
												className='absolute top-1/2 right-1.5 -translate-y-1/2 cursor-pointer rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground'
											>
												<Trash2 className='size-4' />
											</button>
										</SimpleTooltip>
									</div>
								</FormField>
							</div>
						))}

						{profile?.enable_lists && !shoppingItem && <ListSelector value={lists} onChange={(v) => setLists(v)} />}

						<div className='flex items-center justify-between gap-2'>
							<Button
								variant='outline'
								size='sm'
								onClick={() => {
									setCustomFields([...customFields, { id: nextCustomFieldId(customFields), name: '', value: '' }]);
								}}
								disabled={customFields.length === 10 || customFields.some((f) => f.name.trim().length === 0 || f.value.trim().length === 0)}
							>
								<Plus />
								Field
							</Button>

							<div className='flex items-center gap-2'>
								<Button variant='ghost' onClick={handleClose}>
									Cancel
								</Button>

								<Button
									requiresOnline
									onClick={handleCreate}
									disabled={name.trim().length === 0 || (shoppingItem && !selectedUser) || hasIncompleteCustomFields(customFields)}
									loading={createItem.isLoading}
								>
									Create
									<Plus />
								</Button>
							</div>
						</div>
					</div>
				</DialogContent>
			</Dialog>
		</>
	);
}
