import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as srs from '../src/data/scheduling.ts';

const now = Date.UTC(2026, 0, 1, 23, 59, 30);
const key = { cardId: 'hi', deckId: 'words', direction: 'forward' };

test('new tasks have no deadline and legacy schedules stay due at the exact millisecond', () => {
  const fresh = srs.initial(key, now);
  assert.equal(srs.classify(fresh, now), 'new');
  assert.equal(srs.dueAt(fresh), null);
  const old = { ...key, algorithm: 'legacy-v1', reviewedAt: now - 1, intervalDays: 0, dueAt: now };
  assert.equal(srs.classify(old, now - 1), 'scheduled');
  assert.equal(srs.classify(old, now), 'due');
  assert.equal(srs.classify(old, now + 1), 'due');
  for (const bad of [0, NaN, -1, 1.1, Infinity, 8640000000000001]) {
    assert.throws(() => srs.initial(key, bad));
  }
  assert.throws(() => srs.initial({ ...key, direction: 'other' }, now));
});

import { getEngine, restore, serialize } from '../src/data/fsrs-adapter.ts';

test('four previews are pure and match actual decisions without network', async t => {
  t.mock.method(globalThis, 'fetch', () => { throw Error('network'); });
  const engine = await getEngine();
  const task = Object.freeze(srs.initial(key, now));
  const options = engine.preview(task, now);
  assert.deepEqual(Object.keys(options).sort(), ['again', 'easy', 'good', 'hard']);
  assert.equal(engine.recall(task, now), null);
  for (const [rating, result] of Object.entries(options)) {
    const next = engine.apply(task, rating, now);
    assert.equal(next.dueAt, result.dueAt);
    assert.equal(next.reps, 1);
    assert.equal(next.lapses, 0);
    assert.equal(next.revision, 1);
    assert.equal(result.intervalMs, next.dueAt - now);
    assert.equal(next.phase, rating === 'easy' ? 'review' : 'learning');
  }
  assert.equal(options.again.intervalMs, 60000);
  assert.equal(options.good.intervalMs, 600000);
  assert.ok(options.hard.intervalMs > options.again.intervalMs);
  assert.equal(globalThis.fetch.mock.callCount(), 0);
});

test('graduation, delayed recall, lapse, relearning, serialization and timezone changes', async () => {
  const engine = await getEngine();
  const learning = engine.apply(srs.initial(key, now), 'good', now);
  const review = engine.apply(learning, 'good', learning.dueAt);
  assert.equal(review.phase, 'review');
  const late = review.dueAt + 30 * 86400000;
  assert.ok(engine.recall(review, late) < engine.recall(review, review.dueAt));
  assert.equal(engine.apply(review, 'hard', late).lapses, 0);
  const forgotten = engine.apply(review, 'again', late);
  assert.equal(forgotten.phase, 'relearning');
  assert.equal(forgotten.lapses, 1);
  assert.equal(forgotten.dueAt, late + 600000);
  const next = engine.apply(forgotten, 'good', forgotten.dueAt);
  assert.equal(next.phase, 'review');
  const oldZone = process.env.TZ;
  try {
    for (const zone of ['UTC','America/New_York','Asia/Novosibirsk']) {
      process.env.TZ = zone;
      const saved = restore(JSON.parse(JSON.stringify(serialize(forgotten))));
      assert.deepEqual(saved, forgotten);
      assert.deepEqual(engine.apply(saved, 'good', saved.dueAt), next);
    }
  } finally { if (oldZone) process.env.TZ = oldZone; else delete process.env.TZ; }
  for (const invalid of [{ stabilityFast: NaN }, { phase: 'new' }, { configId: 'old' }, { learningStep: 8 }, { revision: 0 }]) {
    assert.throws(() => restore({ ...review, ...invalid }));
  }
  assert.throws(() => engine.apply(next, 'bad', next.dueAt));
  assert.throws(() => engine.apply(next, 'again', next.lastReviewedAt - 1));
  assert.throws(() => engine.apply(next, 'easy', 8640000000000000));
  for (let state = next, i = 0; i < 10; i++) {
    state = engine.apply(state, 'easy', state.dueAt);
    assert.ok(state.scheduledDays <= 365);
  }
});

test('invalid phase and interval combinations cannot be restored or applied', async () => {
  const engine = await getEngine();
  const task = srs.initial(key, now);
  const review = engine.apply(task,'easy',now);
  const learning = engine.apply(task,'good',now);
  assert.throws(() => restore({ ...review, phase:'learning' }));
  assert.throws(() => restore({ ...learning, phase:'review', learningStep:0 }));
  assert.throws(() => restore({ ...learning, phase:'relearning', learningStep:0 }));
  assert.throws(() => engine.apply({ ...key, algorithm:'legacy-v1', reviewedAt:now, dueAt:NaN, intervalDays:7 },'good',now));
});
