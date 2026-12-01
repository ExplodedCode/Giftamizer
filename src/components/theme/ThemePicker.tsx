import * as React from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';

import { cn } from '../../lib/utils';
import { useTheme, type ThemePreference } from './ThemeProvider';

const OPTIONS: { value: ThemePreference; icon: React.ReactNode; label: string }[] = [
	{ value: 'light', icon: <Sun className='size-4' />, label: 'Light' },
	{ value: 'dark', icon: <Moon className='size-4' />, label: 'Dark' },
	{ value: 'system', icon: <Monitor className='size-4' />, label: 'System' },
];

/**
 * Light / Dark / System segmented picker. Applies immediately (the preference
 * lives in localStorage via ThemeProvider). `size='lg'` is the roomier version
 * used in the welcome dialog; the default fits the avatar menu.
 */
export function ThemePicker({ size = 'default', className }: { size?: 'default' | 'lg'; className?: string }) {
	const { theme, setTheme } = useTheme();

	return (
		<div role='radiogroup' aria-label='Theme' className={cn('flex items-center gap-1', size === 'lg' && 'gap-2', className)}>
			{OPTIONS.map((option) => (
				<button
					key={option.value}
					type='button'
					role='radio'
					aria-checked={theme === option.value}
					title={option.label}
					onClick={() => setTheme(option.value)}
					className={cn(
						'flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md border font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 [&_svg]:shrink-0',
						size === 'lg' ? 'rounded-lg px-3 py-2.5 text-sm' : 'px-2 py-1.5 text-xs',
						theme === option.value
							? 'border-primary/30 bg-primary/10 text-primary'
							: cn('text-muted-foreground hover:bg-accent hover:text-foreground', size === 'lg' ? 'border-border' : 'border-transparent')
					)}
				>
					{option.icon}
					{option.label}
				</button>
			))}
		</div>
	);
}
