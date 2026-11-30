import React from 'react';
import { createPortal } from 'react-dom';

import { closestCenter, DndContext, DragOverlay, MeasuringStrategy } from '@dnd-kit/core';
import { arrayMove, rectSortingStrategy, SortableContext, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { X } from 'lucide-react';

import ImageCropper from './ImageCropper';
import { NO_DRAG_ATTR, preventTouchContextMenu, SUPPRESS_CLICK_MS, useGuardedListeners, useHoldToDragSensors } from './SortableItemList';
import { useSnackbar } from '../lib/snackbar';
import { ItemImageDraft } from '../lib/useSupabase/types';
import { remoteUrlToDataUrl } from '../lib/useSupabase/utils';
import { cn } from '../lib/utils';
import { SimpleTooltip } from './ui/tooltip';

export const MAX_ITEM_IMAGES = 6;

/** A brand-new (not yet persisted) draft image, with a unique client-side identity. */
export const newImageDraft = (url: string, source?: string): ItemImageDraft => ({ url, source, tempId: crypto.randomUUID() });

/**
 * Returns a function that downloads a scraped remote image and adds it to the
 * draft as a `data:` URL, so it gets uploaded on save like any picked image.
 * (Adding the bare remote URL would save an item_images row with no file in
 * storage behind it.) If the remote host blocks the download, the user is
 * told to upload it manually instead.
 */
export function useRemoteImageImport(setImages: React.Dispatch<React.SetStateAction<ItemImageDraft[]>>) {
	const { enqueueSnackbar } = useSnackbar();

	return React.useCallback(
		async (src: string, opts?: { onlyIfEmpty?: boolean; silent?: boolean }) => {
			const dataUrl = await remoteUrlToDataUrl(src);
			if (!dataUrl) {
				if (!opts?.silent) enqueueSnackbar("Couldn't import that image from the website. Save it and upload it manually instead.", { variant: 'warning' });
				return;
			}

			setImages((prev) => {
				if (prev.length >= MAX_ITEM_IMAGES) return prev;
				if (opts?.onlyIfEmpty && prev.length > 0) return prev;
				if (prev.some((i) => i.source === src)) return prev;
				return [...prev, newImageDraft(dataUrl, src)];
			});
		},
		[setImages, enqueueSnackbar]
	);
}

type ItemImagesInputProps = {
	value: ItemImageDraft[];
	onChange: (value: ItemImageDraft[]) => void;
	/** Auto-populates the trailing "add" tile when there are no images yet (e.g. a freshly scraped URL preview). */
	importedImage?: string;
	/** Fires when any child crop dialog opens/closes, so a parent tour can hide its tooltips while one is open. */
	onDialogOpenChange?: (open: boolean) => void;
	tourElement?: string;
};

// A new/not-yet-persisted image has no id yet, so it carries a client-side
// tempId for React keys and drag tracking. (Not its url: that's a huge data:
// string that changes on re-crop, and identical crops would collide.)
const keyOf = (img: ItemImageDraft, index: number) => img.id ?? img.tempId ?? `idx-${index}`;

/**
 * Multi-image picker built by composing one ImageCropper per current image
 * plus a trailing "add" instance - each crop dialog, dropzone and paste
 * handler is reused as-is rather than reimplemented.
 *
 * Reordering works like the item lists (SortableItemList): press and hold a
 * tile to lift it, a ghost follows the pointer and the other tiles make room.
 * A quick click or tap still opens the crop dialog, and the click that follows
 * a drop is swallowed so it doesn't.
 */
export default function ItemImagesInput({ value, onChange, importedImage, onDialogOpenChange, tourElement }: ItemImagesInputProps) {
	const sensors = useHoldToDragSensors();

	const [activeKey, setActiveKey] = React.useState<string | null>(null);
	const suppressClickUntil = React.useRef(0);

	const keys = value.map(keyOf);
	const canReorder = value.length > 1;

	const remove = (index: number) => {
		onChange(value.filter((_, i) => i !== index));
	};

	const endDrag = () => {
		setActiveKey(null);
		suppressClickUntil.current = Date.now() + SUPPRESS_CLICK_MS;
	};

	const positionOf = (id: string | number) => keys.indexOf(String(id)) + 1;
	const activeImage = activeKey ? value[keys.indexOf(activeKey)] : undefined;

	return (
		<div className='flex flex-col gap-2'>
			<DndContext
				sensors={sensors}
				collisionDetection={closestCenter}
				measuring={{ droppable: { strategy: MeasuringStrategy.Always } }}
				autoScroll={{ threshold: { x: 0, y: 0.2 }, acceleration: 15 }}
				accessibility={{
					announcements: {
						onDragStart: ({ active }) => `Picked up image ${positionOf(active.id)}.`,
						onDragOver: ({ over }) => (over ? `Over position ${positionOf(over.id)}.` : 'Not over a position.'),
						onDragEnd: ({ over }) => (over ? `Dropped at position ${positionOf(over.id)}.` : 'Dropped.'),
						onDragCancel: () => 'Moving the image was cancelled.',
					},
					screenReaderInstructions: { draggable: 'Press and hold an image, then drag it to change its position.' },
				}}
				onDragStart={({ active }) => {
					setActiveKey(String(active.id));
					navigator.vibrate?.(15);
				}}
				onDragEnd={({ active, over }) => {
					if (over && active.id !== over.id) {
						const from = keys.indexOf(String(active.id));
						const to = keys.indexOf(String(over.id));
						// Same render as the drop, so the ghost animates into the new slot.
						if (from !== -1 && to !== -1) onChange(arrayMove(value, from, to));
					}
					endDrag();
				}}
				onDragCancel={endDrag}
			>
				<div
					className='grid grid-cols-2 gap-3 sm:grid-cols-3'
					onClickCapture={(e) => {
						if (activeKey || Date.now() < suppressClickUntil.current) {
							e.preventDefault();
							e.stopPropagation();
						}
					}}
				>
					<SortableContext items={keys} strategy={rectSortingStrategy} disabled={!canReorder}>
						{value.map((img, index) => (
							<SortableImageTile key={keys[index]} id={keys[index]} disabled={!canReorder}>
								<ImageCropper
									value={img.url || undefined}
									// ImageCropper's own in-dialog clear button calls onChange(undefined); removing a
									// slot is handled by the X badge below instead, so a clear here is a no-op re-crop.
									onChange={(url) => onChange(value.map((v, i) => (i === index ? { ...v, url: url ?? v.url } : v)))}
									onClick={() => onDialogOpenChange?.(true)}
									onClose={() => onDialogOpenChange?.(false)}
									square
									className='aspect-square w-full'
									{...(index === 0 ? { tour_element: tourElement } : {})}
								/>

								<SimpleTooltip title='Remove image'>
									<button
										type='button'
										aria-label='Remove image'
										{...{ [NO_DRAG_ATTR]: '' }}
										onClick={() => remove(index)}
										className='absolute -top-1.5 -right-1.5 z-10 cursor-pointer rounded-full bg-black/60 p-1 text-white shadow transition-colors hover:bg-black/80'
									>
										<X className='size-3.5' />
									</button>
								</SimpleTooltip>
							</SortableImageTile>
						))}
					</SortableContext>

					{value.length < MAX_ITEM_IMAGES && (
						<ImageCropper
							// ImageCropper keeps the last picked image in its own state so reopening it
							// shows that image again. That's right for a tile you're re-cropping but wrong
							// for the "add" tile, so remount it (fresh, empty) after every add/remove.
							key={`add-${value.length}`}
							value={undefined}
							onChange={(url) => {
								if (url) onChange([...value, newImageDraft(url)]);
							}}
							onClick={() => onDialogOpenChange?.(true)}
							onClose={() => onDialogOpenChange?.(false)}
							square
							className='aspect-square w-full'
							importedImage={value.length === 0 ? importedImage : undefined}
							{...(value.length === 0 ? { tour_element: tourElement } : {})}
						/>
					)}
				</div>

				{/* Portaled to <body>: the dialog this sits in is centered with a transform, which would
				    otherwise become the containing block of the ghost's position: fixed and offset it. */}
				{createPortal(
					<DragOverlay zIndex={1000}>
						{activeImage ? (
							<div className='aspect-square w-full scale-[1.04] cursor-grabbing overflow-hidden rounded-xl bg-muted shadow-2xl ring-2 ring-primary/40'>
								{activeImage.url && <img src={activeImage.url} alt='' draggable={false} className='size-full object-cover' />}
							</div>
						) : null}
					</DragOverlay>,
					document.body
				)}
			</DndContext>

			{canReorder && <p className='text-center text-xs text-muted-foreground'>Press and hold an image to move it. The first image is shown on the item.</p>}
		</div>
	);
}

interface SortableImageTileProps {
	id: string;
	disabled?: boolean;
	children: React.ReactNode;
}
function SortableImageTile({ id, disabled, children }: SortableImageTileProps) {
	const { setNodeRef, listeners, transform, transition, isDragging } = useSortable({ id, disabled });
	// The tile opens its crop dialog through a portal.
	const guardedListeners = useGuardedListeners(listeners);

	return (
		<div
			ref={setNodeRef}
			style={{ transform: CSS.Translate.toString(transform), transition }}
			// touch-manipulation: swipes still scroll before the hold delay. No text
			// selection, iOS callout or Android long-press menu while holding.
			className='relative touch-manipulation select-none [-webkit-touch-callout:none]'
			onContextMenu={preventTouchContextMenu}
			{...guardedListeners}
		>
			<div className={cn('transition-opacity', isDragging && 'opacity-40')}>{children}</div>
			{isDragging && <div aria-hidden className='pointer-events-none absolute inset-0 rounded-xl border-2 border-dashed border-primary/60' />}
		</div>
	);
}
