import { forwardRef, useImperativeHandle, useState, type HTMLAttributes } from 'react';

// Adapted from Lucide Animated home.json; see LICENSE in this directory.
export interface HomeIconHandle { startAnimation: () => void; stopAnimation: () => void }
interface HomeIconProps extends HTMLAttributes<HTMLSpanElement> { size?: number }
export const HomeIcon = forwardRef<HomeIconHandle, HomeIconProps>(function HomeIcon({ size = 28, ...props }, ref) {
	const [playCount, setPlayCount] = useState(0);
	useImperativeHandle(ref, () => ({ startAnimation: () => setPlayCount((count) => count + 1), stopAnimation: () => {} }), []);
	return <span {...props}><svg className={`registry-home-svg${playCount ? ' is-animated' : ''}`} fill="none" height={size} width={size} stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" viewBox="0 0 24 24"><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /><path key={playCount} pathLength="1" d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8" /></svg></span>;
});
