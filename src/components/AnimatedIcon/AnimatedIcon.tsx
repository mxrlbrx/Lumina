import { useEffect, useRef, type ComponentType, type Ref } from 'react';
import { HomeIcon } from './registry/home';
import { BookTextIcon } from './registry/book-text';
import { ChartNoAxesColumnIncreasingIcon } from './registry/chart-no-axes-column-increasing';
import { SettingsIcon } from './registry/settings';
import { PlusIcon } from './registry/plus';
import { EarthIcon } from './registry/earth';
import { BinaryIcon } from './registry/binary';
import { PenToolIcon } from './registry/pen-tool';
import { DeleteIcon } from './registry/delete';
import { ChevronRightIcon } from './registry/chevron-right';
import { CheckIcon } from './registry/check';
import { RotateCCWIcon } from './registry/rotate-ccw';
import { DownloadIcon } from './registry/download';
import { UploadIcon } from './registry/upload';
import './_animatedIcon.scss';

type Handle = { startAnimation: () => void; stopAnimation: () => void };
type IconComponent = ComponentType<{ size?: number; ref?: Ref<Handle> }>;
const icons: Record<string, IconComponent> = {
	home: HomeIcon, book: BookTextIcon, chart: ChartNoAxesColumnIncreasingIcon,
	settings: SettingsIcon, plus: PlusIcon, earth: EarthIcon, code: BinaryIcon,
	edit: PenToolIcon, delete: DeleteIcon, chevron: ChevronRightIcon, check: CheckIcon,
	repeat: RotateCCWIcon, download: DownloadIcon, upload: UploadIcon,
};
export type AnimatedIconName = 'home' | 'book' | 'chart' | 'settings' | 'plus' | 'earth' | 'code' | 'edit' | 'delete' | 'chevron' | 'check' | 'repeat' | 'download' | 'upload';
export function AnimatedIcon({ name, size = 24 }: { name: AnimatedIconName; size?: number }) {
	const icon = useRef<Handle>(null);
	const wrapper = useRef<HTMLSpanElement>(null);
	useEffect(() => {
		const control = wrapper.current?.closest('a, button');
		if (!control) return;
		let timer: number | undefined;
		const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		const start = () => { if (!reduced() && !control.matches(':disabled')) icon.current?.startAnimation(); };
		const stop = () => { icon.current?.stopAnimation(); };
		const touch = (event: Event) => {
			if ((event as PointerEvent).pointerType === 'mouse' || reduced()) return;
			start(); window.clearTimeout(timer); timer = window.setTimeout(stop, 1400);
		};
		control.addEventListener('mouseenter', start); control.addEventListener('mouseleave', stop);
		control.addEventListener('pointerdown', touch); control.addEventListener('focus', start); control.addEventListener('blur', stop);
		return () => { window.clearTimeout(timer); control.removeEventListener('mouseenter', start); control.removeEventListener('mouseleave', stop); control.removeEventListener('pointerdown', touch); control.removeEventListener('focus', start); control.removeEventListener('blur', stop); };
	}, []);
	const Icon = icons[name];
	return <span ref={wrapper} className="animated-icon" aria-hidden="true"><Icon ref={icon} size={size} /></span>;
}
