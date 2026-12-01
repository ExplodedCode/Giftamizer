import * as React from 'react';

const COLORS = ['var(--primary)', 'var(--festive)', 'var(--status-purchased)', '#3b82f6', '#a855f7', '#ec4899'];

/**
 * A one-shot, CSS-only confetti burst (see `.confetti-piece` in index.css). It
 * fills its nearest positioned ancestor, ignores the pointer, and renders
 * nothing for people who prefer reduced motion.
 */
export function Confetti({ pieces = 28 }: { pieces?: number }) {
	// Random once per mount, so re-renders don't reshuffle the burst mid-flight.
	const particles = React.useMemo(
		() =>
			Array.from({ length: pieces }, (_, i) => {
				const angle = (Math.PI * 2 * i) / pieces + Math.random() * 0.5;
				const distance = 90 + Math.random() * 110;
				return {
					x: Math.cos(angle) * distance,
					// bias upward a little, then gravity in the keyframes pulls it back down
					y: Math.sin(angle) * distance - 40,
					rotate: Math.random() * 720 - 360,
					delay: Math.random() * 120,
					color: COLORS[i % COLORS.length],
					round: i % 3 === 0,
				};
			}),
		[pieces]
	);

	return (
		<div aria-hidden className='pointer-events-none absolute inset-0 overflow-visible'>
			{particles.map((p, i) => (
				<span
					key={i}
					className='confetti-piece'
					style={
						{
							'--confetti-x': `${p.x}px`,
							'--confetti-y': `${p.y}px`,
							'--confetti-r': `${p.rotate}deg`,
							animationDelay: `${p.delay}ms`,
							backgroundColor: p.color,
							borderRadius: p.round ? '9999px' : '2px',
						} as React.CSSProperties
					}
				/>
			))}
		</div>
	);
}
