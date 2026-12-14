import * as React from 'react';
import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';
import { Check, ChevronRight, Circle } from 'lucide-react';

import { cn } from '../../lib/utils';

const DropdownMenuGroup = DropdownMenuPrimitive.Group;
const DropdownMenuPortal = DropdownMenuPrimitive.Portal;
const DropdownMenuSub = DropdownMenuPrimitive.Sub;
const DropdownMenuRadioGroup = DropdownMenuPrimitive.RadioGroup;

/** How long after a press outside an open menu is released its click may still arrive. Touch clicks can come a little late. */
const OUTSIDE_CLICK_GRACE_MS = 400;

interface MenuOpenState {
	open: boolean;
	setOpen: (open: boolean) => void;
}
const MenuOpenContext = React.createContext<MenuOpenState | null>(null);

/** Radix's root with its open state held here, so the trigger and content below can open and close it themselves. */
function DropdownMenu({ open: openProp, defaultOpen = false, onOpenChange, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Root>) {
	const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
	const open = openProp ?? uncontrolledOpen;

	const openRef = React.useRef(open);
	openRef.current = open;

	const setOpen = React.useCallback(
		(next: boolean) => {
			if (next === openRef.current) return;
			openRef.current = next;
			if (openProp === undefined) setUncontrolledOpen(next);
			onOpenChange?.(next);
		},
		[openProp, onOpenChange]
	);

	const state = React.useMemo(() => ({ open, setOpen }), [open, setOpen]);

	return (
		<MenuOpenContext.Provider value={state}>
			<DropdownMenuPrimitive.Root open={open} onOpenChange={setOpen} {...props} />
		</MenuOpenContext.Provider>
	);
}

/**
 * Radix opens a menu on pointerdown, but on a touch screen that is also how a
 * swipe starts: scrolling past the button would open the menu under the
 * finger, and lifting it would pick whichever item it landed on. Touch and pen
 * presses are left alone and open the menu on their click instead, which the
 * browser only sends for a tap that didn't move. Mouse and keyboard keep
 * Radix's behavior.
 */
function DropdownMenuTrigger({ onPointerDown, onClick, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Trigger>) {
	const menu = React.useContext(MenuOpenContext);
	const tapRef = React.useRef(false);

	return (
		<DropdownMenuPrimitive.Trigger
			{...props}
			onPointerDown={(e) => {
				onPointerDown?.(e);
				tapRef.current = !!menu && e.pointerType !== 'mouse';
				// skips Radix's own handler, which opens the menu now
				if (tapRef.current) e.preventDefault();
			}}
			onClick={(e) => {
				onClick?.(e);
				// detail is 0 for a click made by the keyboard, which Radix already handled on keydown
				if (!menu || !tapRef.current || e.defaultPrevented || e.detail === 0 || props.disabled) return;
				tapRef.current = false;
				menu.setOpen(!menu.open);
			}}
		/>
	);
}

/** Ends the guard armed by the latest press outside an open menu. */
let endOutsideClickGuard: (() => void) | undefined;

/**
 * Swallows the click a press outside an open menu produces, and closes the
 * menu. Without this, Radix closes the menu as the press starts and gives the
 * page its pointer events back straight away, so the click still lands on
 * whatever was under the pointer: a card or list row behind the menu opens
 * when all you meant was to close the menu. The guard lets go once that click
 * is swallowed, when the press is cancelled (it became a scroll), when the next
 * press starts, or shortly after release if no click follows.
 */
function guardOutsideClick(close: () => void) {
	endOutsideClickGuard?.();

	let timer: ReturnType<typeof setTimeout> | undefined;
	const swallow = (e: MouseEvent) => {
		e.preventDefault();
		e.stopPropagation();
		end();
		// On touch, Radix waits for this very click to close the menu, and it never gets it now.
		close();
	};
	const release = () => {
		clearTimeout(timer);
		timer = setTimeout(end, OUTSIDE_CLICK_GRACE_MS);
	};
	const end = () => {
		clearTimeout(timer);
		window.removeEventListener('click', swallow, true);
		window.removeEventListener('pointerup', release, true);
		window.removeEventListener('pointercancel', end, true);
		window.removeEventListener('pointerdown', end, true);
		if (endOutsideClickGuard === end) endOutsideClickGuard = undefined;
	};

	// Capture on window runs before any other listener, React's included.
	window.addEventListener('click', swallow, true);
	window.addEventListener('pointerup', release, true);
	window.addEventListener('pointercancel', end, true);
	// Added while the arming press is already past window, so only the next press ends it.
	window.addEventListener('pointerdown', end, true);
	endOutsideClickGuard = end;
}

/** While the menu is open, a press outside every open menu only closes it. */
function useOutsidePressOnlyCloses(menu: MenuOpenState | null) {
	const open = !!menu?.open;
	const setOpen = menu?.setOpen;

	React.useEffect(() => {
		if (!open || !setOpen) return;

		const onPointerDown = (e: PointerEvent) => {
			if (e.target instanceof Element && e.target.closest('[role="menu"]')) return;
			guardOutsideClick(() => setOpen(false));
		};

		// Capture, so it's armed before Radix (or anything else) reacts to the press.
		document.addEventListener('pointerdown', onPointerDown, true);
		return () => document.removeEventListener('pointerdown', onPointerDown, true);
	}, [open, setOpen]);
}

function DropdownMenuContent({ className, sideOffset = 4, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Content>) {
	useOutsidePressOnlyCloses(React.useContext(MenuOpenContext));

	return (
		<DropdownMenuPrimitive.Portal>
			<DropdownMenuPrimitive.Content
				data-slot='dropdown-menu-content'
				sideOffset={sideOffset}
				className={cn(
					'z-50 min-w-[8rem] overflow-hidden rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md',
					'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95',
					'data-[side=bottom]:slide-in-from-top-2 data-[side=top]:slide-in-from-bottom-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2',
					className
				)}
				{...props}
			/>
		</DropdownMenuPrimitive.Portal>
	);
}

function DropdownMenuItem({
	className,
	inset,
	variant = 'default',
	...props
}: React.ComponentProps<typeof DropdownMenuPrimitive.Item> & { inset?: boolean; variant?: 'default' | 'destructive' }) {
	return (
		<DropdownMenuPrimitive.Item
			data-slot='dropdown-menu-item'
			className={cn(
				"relative flex cursor-pointer select-none items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 [&_svg]:shrink-0",
				variant === 'destructive' && 'text-destructive focus:bg-destructive/10 focus:text-destructive',
				inset && 'pl-8',
				className
			)}
			{...props}
		/>
	);
}

function DropdownMenuCheckboxItem({ className, children, checked, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.CheckboxItem>) {
	return (
		<DropdownMenuPrimitive.CheckboxItem
			data-slot='dropdown-menu-checkbox-item'
			className={cn(
				'relative flex cursor-pointer select-none items-center gap-2 rounded-md py-1.5 pr-2 pl-8 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
				className
			)}
			checked={checked}
			{...props}
		>
			<span className='pointer-events-none absolute left-2 flex size-3.5 items-center justify-center'>
				<DropdownMenuPrimitive.ItemIndicator>
					<Check className='size-4' />
				</DropdownMenuPrimitive.ItemIndicator>
			</span>
			{children}
		</DropdownMenuPrimitive.CheckboxItem>
	);
}

function DropdownMenuRadioItem({ className, children, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.RadioItem>) {
	return (
		<DropdownMenuPrimitive.RadioItem
			data-slot='dropdown-menu-radio-item'
			className={cn(
				'relative flex cursor-pointer select-none items-center gap-2 rounded-md py-1.5 pr-2 pl-8 text-sm outline-none transition-colors focus:bg-accent focus:text-accent-foreground data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
				className
			)}
			{...props}
		>
			<span className='pointer-events-none absolute left-2 flex size-3.5 items-center justify-center'>
				<DropdownMenuPrimitive.ItemIndicator>
					<Circle className='size-2 fill-current' />
				</DropdownMenuPrimitive.ItemIndicator>
			</span>
			{children}
		</DropdownMenuPrimitive.RadioItem>
	);
}

function DropdownMenuLabel({ className, inset, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Label> & { inset?: boolean }) {
	return <DropdownMenuPrimitive.Label data-slot='dropdown-menu-label' className={cn('px-2 py-1.5 text-sm font-semibold', inset && 'pl-8', className)} {...props} />;
}

function DropdownMenuSeparator({ className, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.Separator>) {
	return <DropdownMenuPrimitive.Separator data-slot='dropdown-menu-separator' className={cn('-mx-1 my-1 h-px bg-border', className)} {...props} />;
}

function DropdownMenuSubTrigger({ className, inset, children, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.SubTrigger> & { inset?: boolean }) {
	return (
		<DropdownMenuPrimitive.SubTrigger
			data-slot='dropdown-menu-sub-trigger'
			className={cn(
				'flex cursor-pointer select-none items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none focus:bg-accent data-[state=open]:bg-accent',
				inset && 'pl-8',
				className
			)}
			{...props}
		>
			{children}
			<ChevronRight className='ml-auto size-4' />
		</DropdownMenuPrimitive.SubTrigger>
	);
}

function DropdownMenuSubContent({ className, ...props }: React.ComponentProps<typeof DropdownMenuPrimitive.SubContent>) {
	return (
		<DropdownMenuPrimitive.SubContent
			data-slot='dropdown-menu-sub-content'
			className={cn(
				'z-50 min-w-[8rem] overflow-hidden rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md',
				'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=closed]:zoom-out-95',
				className
			)}
			{...props}
		/>
	);
}

export {
	DropdownMenu,
	DropdownMenuTrigger,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuCheckboxItem,
	DropdownMenuRadioItem,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuGroup,
	DropdownMenuPortal,
	DropdownMenuSub,
	DropdownMenuSubContent,
	DropdownMenuSubTrigger,
	DropdownMenuRadioGroup,
};
