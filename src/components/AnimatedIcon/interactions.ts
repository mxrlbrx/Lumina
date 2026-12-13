type InteractiveControl = EventTarget & { matches: (selector: string) => boolean };
type InteractionOptions = { navigation?: boolean };

/** Navigation uses hover on mouse and click on touch; other controls also react to clicks. */
export function bindIconInteractions(control: InteractiveControl, play: () => void, reduced: () => boolean, options: InteractionOptions = {}) {
	let pointerType: string | null = null;
	const run = () => { if (!reduced() && !control.matches(':disabled')) play(); };
	const onEnter = (event: Event) => { if ((event as PointerEvent).pointerType === 'mouse') run(); };
	const onDown = (event: Event) => { pointerType = (event as PointerEvent).pointerType; };
	const onCancel = () => { pointerType = null; };
	const onFocus = () => { if (options.navigation && !pointerType && control.matches(':focus-visible')) run(); };
	const onClick = () => {
		if (!options.navigation || (pointerType !== null && pointerType !== 'mouse')) run();
		pointerType = null;
	};
	control.addEventListener('pointerenter', onEnter);
	control.addEventListener('pointerdown', onDown);
	control.addEventListener('pointercancel', onCancel);
	control.addEventListener('focus', onFocus);
	control.addEventListener('click', onClick);
	return () => {
		control.removeEventListener('pointerenter', onEnter);
		control.removeEventListener('pointerdown', onDown);
		control.removeEventListener('pointercancel', onCancel);
		control.removeEventListener('focus', onFocus);
		control.removeEventListener('click', onClick);
	};
}
