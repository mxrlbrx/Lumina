import { test } from 'node:test';
import assert from 'node:assert/strict';
import { advanceCard, initialSession } from '../src/pages/Study/session.ts';

test('answers advance a demo session and count known cards', () => {
  const first = advanceCard(initialSession, true, 2);
  assert.deepEqual(first, { index: 1, known: 1 });
  assert.deepEqual(advanceCard(first, false, 2), { index: 2, known: 1 });
});

test('a completed session cannot advance past its last card', () => {
  assert.deepEqual(advanceCard({ index: 2, known: 1 }, true, 2), { index: 2, known: 1 });
});
