import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scheduleReview, isDue } from '../src/data/scheduling.ts';

const now = Date.UTC(2026, 0, 1);
test('known cards graduate through increasing intervals', () => {
  const first = scheduleReview(undefined, true, now);
  assert.equal(first.intervalDays, 1);
  assert.equal(first.dueAt, now + 86400000);
  const second = scheduleReview(first, true, first.dueAt);
  assert.equal(second.intervalDays, 3);
  assert.equal(scheduleReview(second, true, second.dueAt).intervalDays, 7);
});
test('forgotten cards reset and become due after ten minutes', () => {
  const progress = scheduleReview({ intervalDays: 7, dueAt: now }, false, now);
  assert.equal(progress.intervalDays, 0);
  assert.equal(isDue(progress, now + 599999), false);
  assert.equal(isDue(progress, now + 600000), true);
  assert.equal(isDue(undefined, now), true);
});
