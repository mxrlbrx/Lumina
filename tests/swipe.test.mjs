import { test } from 'node:test';
import assert from 'node:assert/strict';
import { swipeAction } from '../src/pages/Study/session.ts';

test('vertical swipes select the expected action', () => {
  assert.equal(swipeAction(4, -80), 'known');
  assert.equal(swipeAction(-5, 80), 'learn');
});

test('short or mostly horizontal gestures do not answer', () => {
  assert.equal(swipeAction(1, 59), null);
  assert.equal(swipeAction(100, 70), null);
});
