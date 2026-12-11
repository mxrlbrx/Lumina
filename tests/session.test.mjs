import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createSession, revealCard, answerCard } from '../src/pages/Study/session.ts';

test('known cards leave the queue and finish the session', () => {
  const session = createSession(2);
  assert.deepEqual(answerCard(answerCard(session, true), true).queue, []);
});

test('revealing queues a card once, even when marked known afterwards', () => {
  let session = createSession(2);
  session = revealCard(revealCard(session));
  assert.deepEqual(session.queue, [0, 1, 0]);
  session = answerCard(session, true);
  assert.deepEqual(session.queue, [1, 0]);
});

test('learning sends a card to the end without duplicate requeues', () => {
  assert.deepEqual(answerCard(createSession(2), false).queue, [1, 0]);
  assert.deepEqual(answerCard(revealCard(createSession(2)), false).queue, [1, 0]);
});

test('actions on an empty queue do not change the session', () => {
  const session = createSession(0);
  assert.deepEqual(answerCard(revealCard(session), true), session);
});
