import * as React from 'react';

import { ChevronLeft, ChevronRight } from 'lucide-react';

import { cn } from '../../lib/utils';
import { StorageImage } from './storage-image';
import { SimpleTooltip } from './tooltip';

const SLIDE_MS = 300;
const AXIS_LOCK_PX = 10; // movement before deciding whether a touch is a swipe or a scroll
const FLICK_VELOCITY = 0.3; // px/ms: a quick flick changes image even if it's short

type CarouselImage = { id: string; url?: string | null };

type ImageCarouselProps = {
	images: CarouselImage[];
	index: number;
	onIndexChange: (index: number) => void;
	alt: string;
	className?: string;
	imageClassName?: string;
	onImageClick?: () => void;
	imageTooltip?: string;
	/** Overlays drawn above the slides, e.g. a close button. */
	children?: React.ReactNode;
};

/**
 * Photo-app style image viewer: the image follows your finger while swiping and
 * slides to the next one on release; the arrows slide too. Loops in both
 * directions by padding the track with a copy of the last image before the
 * first and of the first after the last, then jumping back once the slide onto
 * a copy finishes.
 */
function ImageCarousel({ images, index, onIndexChange, alt, className, imageClassName, onImageClick, imageTooltip, children }: ImageCarouselProps) {
	const count = images.length;
	const loop = count > 1;
	const slides = loop ? [images[count - 1], ...images, images[0]] : images;

	// Position in `slides`, which is one ahead of `index` when looping.
	const [pos, setPos] = React.useState(loop ? index + 1 : 0);
	const [animate, setAnimate] = React.useState(false);
	const [dragPx, setDragPx] = React.useState(0);

	const toIndex = React.useCallback((p: number) => (loop ? (p - 1 + count) % count : 0), [loop, count]);
	const onCopy = loop && (pos === 0 || pos === count + 1);

	// Follow index changes made outside (thumbnails, reopening, images removed).
	React.useEffect(() => {
		const target = loop ? Math.min(index, count - 1) + 1 : 0;
		const outOfRange = loop ? pos > count + 1 : pos !== 0;
		if (outOfRange || toIndex(pos) !== toIndex(target)) {
			setAnimate(true);
			setPos(target);
		}
	}, [index, count]);

	// After sliding onto a copy, jump to the real image it stands for, without animating.
	React.useEffect(() => {
		if (!onCopy) return;
		const timer = setTimeout(() => {
			setAnimate(false);
			setPos(pos === 0 ? count : 1);
		}, SLIDE_MS);
		return () => clearTimeout(timer);
	}, [onCopy, pos, count]);

	const go = (delta: number) => {
		if (!loop || onCopy) return; // mid-wrap: let the jump land first
		const next = pos + delta;
		setAnimate(true);
		setDragPx(0);
		setPos(next);
		onIndexChange(toIndex(next));
	};

	// --- touch dragging ---
	const viewport = React.useRef<HTMLDivElement>(null);
	const touch = React.useRef<{ x: number; y: number; t: number; axis: 'x' | 'y' | null } | null>(null);

	const handleTouchStart = (e: React.TouchEvent) => {
		if (!loop || onCopy || e.touches.length !== 1) {
			touch.current = null;
			return;
		}
		touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp, axis: null };
	};

	const handleTouchMove = (e: React.TouchEvent) => {
		const start = touch.current;
		if (!start) return;
		if (e.touches.length !== 1) {
			// a second finger joined (pinch): drop the swipe
			touch.current = null;
			setAnimate(true);
			setDragPx(0);
			return;
		}

		const dx = e.touches[0].clientX - start.x;
		const dy = e.touches[0].clientY - start.y;
		if (!start.axis) {
			if (Math.abs(dx) < AXIS_LOCK_PX && Math.abs(dy) < AXIS_LOCK_PX) return;
			start.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
		}
		if (start.axis !== 'x') return;

		setAnimate(false);
		setDragPx(dx);
	};

	const handleTouchEnd = (e: React.TouchEvent) => {
		const start = touch.current;
		touch.current = null;
		if (!start || start.axis !== 'x') return;

		const dx = e.changedTouches[0].clientX - start.x;
		const width = viewport.current?.offsetWidth ?? 1;
		const velocity = Math.abs(dx) / Math.max(1, e.timeStamp - start.t);

		if (Math.abs(dx) > width * 0.25 || (Math.abs(dx) > AXIS_LOCK_PX * 2 && velocity > FLICK_VELOCITY)) {
			go(dx < 0 ? 1 : -1);
		} else {
			// not far enough: spring back
			setAnimate(true);
			setDragPx(0);
		}
	};

	const handleTouchCancel = () => {
		touch.current = null;
		setAnimate(true);
		setDragPx(0);
	};

	return (
		<div
			ref={viewport}
			className={cn('relative touch-pan-y overflow-hidden select-none', className)}
			onTouchStart={handleTouchStart}
			onTouchMove={handleTouchMove}
			onTouchEnd={handleTouchEnd}
			onTouchCancel={handleTouchCancel}
		>
			<div
				className={cn('flex', animate && 'transition-transform ease-out motion-reduce:transition-none')}
				style={{ transform: `translateX(calc(${-pos * 100}% + ${dragPx}px))`, transitionDuration: animate ? `${SLIDE_MS}ms` : undefined }}
			>
				{slides.map((img, i) => {
					const isCopy = loop && (i === 0 || i === count + 1);
					return (
						<div key={isCopy ? `${img.id}-copy-${i}` : img.id} className='flex w-full shrink-0 items-center justify-center' aria-hidden={i !== pos || undefined}>
							<SimpleTooltip title={imageTooltip} side='top'>
								<StorageImage
									src={img.url ?? ''}
									alt={isCopy ? '' : alt}
									draggable={false}
									decoding='async'
									className={cn('w-full', onImageClick && 'cursor-zoom-out', imageClassName)}
									onClick={onImageClick}
								/>
							</SimpleTooltip>
						</div>
					);
				})}
			</div>

			{loop && (
				<>
					<button
						type='button'
						aria-label='Previous image'
						onClick={() => go(-1)}
						className='absolute top-1/2 left-2 -translate-y-1/2 cursor-pointer rounded-full bg-black/50 p-1.5 text-white transition-colors hover:bg-black/70'
					>
						<ChevronLeft className='size-5' />
					</button>
					<button
						type='button'
						aria-label='Next image'
						onClick={() => go(1)}
						className='absolute top-1/2 right-2 -translate-y-1/2 cursor-pointer rounded-full bg-black/50 p-1.5 text-white transition-colors hover:bg-black/70'
					>
						<ChevronRight className='size-5' />
					</button>
					<span className='absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/50 px-2 py-0.5 text-xs text-white'>
						{toIndex(pos) + 1} / {count}
					</span>
				</>
			)}

			{children}
		</div>
	);
}

export { ImageCarousel };
