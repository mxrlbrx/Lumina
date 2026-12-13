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
import { bindIconInteractions } from './interactions';
import './_animatedIcon.scss';

type Handle = { startAnimation: () => void; stopAnimation: () => void };
type IconComponent = ComponentType<{ size?: number; ref?: Ref<Handle> }>;
export type AnimatedIconName = 'home' | 'book' | 'chart' | 'settings' | 'plus' | 'earth' | 'code' | 'edit' | 'delete' | 'chevron' | 'check' | 'repeat' | 'download' | 'upload';
const icons: Record<AnimatedIconName, IconComponent> = {
	home: HomeIcon, book: BookTextIcon, chart: ChartNoAxesColumnIncreasingIcon,
	settings: SettingsIcon, plus: PlusIcon, earth: EarthIcon, code: BinaryIcon,
	edit: PenToolIcon, delete: DeleteIcon, chevron: ChevronRightIcon, check: CheckIcon,
	repeat: RotateCCWIcon, download: DownloadIcon, upload: UploadIcon,
};
export function AnimatedIcon({ name, size = 24, navigation = false }: { name: AnimatedIconName; size?: number; navigation?: boolean }) {
	const icon = useRef<Handle>(null);
	const wrapper = useRef<HTMLSpanElement>(null);
	useEffect(() => {
		const control = wrapper.current?.closest('a, button');
		if (!control) return;
		const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
		return bindIconInteractions(control, () => icon.current?.startAnimation(), reduced, { navigation });
	}, [navigation]);
	const Icon = icons[name];
	return <span ref={wrapper} className="animated-icon" aria-hidden="true"><Icon ref={icon} size={size} /></span>;
}
