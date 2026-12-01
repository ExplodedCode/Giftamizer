import { cn } from '../../lib/utils';

/** Small circular progress indicator (the sidebar's "Getting started" row). */
export function ProgressRing({ value, max, size = 22, className }: { value: number; max: number; size?: number; className?: string }) {
	const stroke = 3;
	const radius = (size - stroke) / 2;
	const circumference = 2 * Math.PI * radius;
	const progress = max > 0 ? Math.min(value / max, 1) : 0;

	return (
		<svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className={cn('-rotate-90', className)} role='img' aria-label={`${value} of ${max} done`}>
			<circle cx={size / 2} cy={size / 2} r={radius} fill='none' strokeWidth={stroke} className='stroke-muted' />
			<circle
				cx={size / 2}
				cy={size / 2}
				r={radius}
				fill='none'
				strokeWidth={stroke}
				strokeLinecap='round'
				strokeDasharray={circumference}
				strokeDashoffset={circumference * (1 - progress)}
				className='stroke-primary transition-[stroke-dashoffset] duration-500 ease-out'
			/>
		</svg>
	);
}
