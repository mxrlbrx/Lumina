import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bindIconInteractions } from '../src/components/AnimatedIcon/interactions.ts';

class Control extends EventTarget { disabled = false; focusVisible = false; matches(selector) { return selector === ':disabled' ? this.disabled : selector === ':focus-visible' && this.focusVisible; } }
function pointer(type, kind) { return Object.assign(new Event(type), { pointerType: kind }); }
test('navigation animates once on mouse hover and never again on mouse click or leave', () => {
  const control = new Control(); let count = 0;
  const dispose = bindIconInteractions(control, () => count++, () => false, { navigation: true });
  control.dispatchEvent(pointer('pointerenter', 'mouse'));
  control.dispatchEvent(pointer('pointerdown', 'mouse'));
  control.dispatchEvent(new Event('focus'));
  control.dispatchEvent(new Event('click'));
  control.dispatchEvent(pointer('pointerleave', 'mouse'));
  assert.equal(count, 1);
  control.dispatchEvent(pointer('pointerenter', 'mouse'));
  assert.equal(count, 2);
  dispose();
});
test('keyboard focus plays once and a mouse focus does not replay', () => {
  const control = new Control(); let count = 0;
  const dispose = bindIconInteractions(control, () => count++, () => false, { navigation: true });
  control.focusVisible = true;
  control.dispatchEvent(new Event('focus'));
  control.dispatchEvent(new Event('click'));
  assert.equal(count, 1);
  control.dispatchEvent(pointer('pointerdown', 'mouse'));
  control.dispatchEvent(new Event('focus'));
  control.dispatchEvent(new Event('click'));
  assert.equal(count, 1);
  dispose();
});
test('navigation touch plays on click, and disabled or reduced motion prevents playback', () => {
  const control = new Control(); let count = 0; let reduced = false;
  const dispose = bindIconInteractions(control, () => count++, () => reduced, { navigation: true });
  control.dispatchEvent(pointer('pointerenter', 'touch'));
  control.dispatchEvent(pointer('pointerdown', 'touch'));
  control.dispatchEvent(new Event('click'));
  assert.equal(count, 1);
  reduced = true; control.dispatchEvent(pointer('pointerenter', 'mouse')); assert.equal(count, 1);
  reduced = false; control.disabled = true; control.dispatchEvent(pointer('pointerdown', 'touch')); control.dispatchEvent(new Event('click')); assert.equal(count, 1);
  dispose();
});
