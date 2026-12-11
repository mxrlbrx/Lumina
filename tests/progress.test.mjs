import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DeckRepository } from '../src/data/decks.ts';

test('migrates existing decks and records atomic local review history', async () => {
  const name = 'test-progress-migration';
  const old = new Dexie(name);
  old.version(1).stores({ decks: 'id, mode', cards: 'id, deckId' });
  await old.table('decks').add({ id: 'd', title: 'Words', mode: 'lang', createdAt: 1 });
  await old.table('cards').add({ id: 'c', deckId: 'd', front: 'Hi', back: 'Привет', createdAt: 1 });
  old.close();
  const repo = new DeckRepository(name);
  try {
    assert.equal((await repo.listCards('d')).length, 1);
    await repo.recordReview('d', 'c', true, 1000000);
    const progress = await repo.progress.get('c');
    assert.equal(progress.intervalDays, 1);
    assert.equal((await repo.reviews.toArray()).length, 1);
    await repo.recordReview('d', 'c', false, 2000000);
    assert.equal((await repo.progress.get('c')).dueAt, 2600000);
    assert.equal((await repo.reviews.toArray()).length, 2);
    repo.close();
    await repo.open();
    assert.equal((await repo.progress.get('c')).intervalDays, 0);
    await assert.rejects(repo.recordReview('d', 'missing', true, 1000000));
    assert.equal((await repo.reviews.toArray()).length, 2);
    await repo.deleteCard('d', 'c');
    assert.equal(await repo.progress.get('c'), undefined);
    assert.equal((await repo.reviews.toArray()).length, 0);
  } finally { await repo.destroy(); }
});

test('deleting a deck removes its review data without touching other decks', async () => {
  const repo = new DeckRepository('test-progress-cascade');
  try {
    const first = await repo.createDeck('lang', 'A');
    const second = await repo.createDeck('lang', 'B');
    const card1 = await repo.saveCard(first.id, { front: 'A', back: 'B' });
    const card2 = await repo.saveCard(second.id, { front: 'C', back: 'D' });
    await repo.recordReview(first.id, card1.id, true, 1000);
    await repo.recordReview(second.id, card2.id, true, 1000);
    await repo.deleteDeck(first.id);
    assert.equal(await repo.progress.get(card1.id), undefined);
    assert.equal((await repo.reviews.where('deckId').equals(first.id).toArray()).length, 0);
    assert.equal((await repo.reviews.where('deckId').equals(second.id).toArray()).length, 1);
    assert.ok(await repo.progress.get(card2.id));
  } finally { await repo.destroy(); }
});
