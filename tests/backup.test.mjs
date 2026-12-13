import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DeckRepository } from '../src/data/decks.ts';
import { exportBackup, importBackup } from '../src/data/backup.ts';

test('backup restores decks, cards, schedules and reviews without overwriting existing data', async () => {
  const source = new DeckRepository('backup-source');
  const target = new DeckRepository('backup-target');
  try {
    const deck = await source.createDeck('lang', 'English');
    const card = await source.saveCard(deck.id, { front: 'Hello', back: 'Привет' });
    await source.recordReview(deck.id, card.id, true, 1000000);
    const backup = await exportBackup(source);
    await target.createDeck('dev', 'Existing');
    await importBackup(target, backup);
    await importBackup(target, backup);
    const imported = await target.listDecks('lang');
    assert.equal(imported.length, 2);
    assert.equal((await target.listDecks('dev')).length, 1);
    for (const copy of imported) {
      const [copyCard] = await target.listCards(copy.id);
      assert.notEqual(copyCard.id, card.id);
      assert.equal((await target.progress.get(copyCard.id)).dueAt, 87400000);
      assert.equal((await target.reviews.where('cardId').equals(copyCard.id).count()), 1);
    }
  } finally { await source.destroy(); await target.destroy(); }
});

test('invalid backup is rejected without changing the database', async () => {
  const repo = new DeckRepository('backup-invalid');
  try {
    await repo.createDeck('lang', 'Kept');
    await assert.rejects(importBackup(repo, { format: 'lumina-backup', version: 1, decks: [], cards: [{ id: 'x', deckId: 'missing' }], progress: [], reviews: [] }));
    assert.equal((await repo.listDecks('lang')).length, 1);
    assert.equal(await repo.cards.count(), 0);
  } finally { await repo.destroy(); }
});

test('duplicate identifiers and cross-deck references are rejected', async () => {
  const repo = new DeckRepository('backup-references');
  try {
    const deck = await repo.createDeck('lang', 'A');
    const card = await repo.saveCard(deck.id, { front: 'A', back: 'B' });
    await repo.recordReview(deck.id, card.id, true, 1000000);
    const backup = await exportBackup(repo);
    await assert.rejects(importBackup(repo, { ...backup, decks: [...backup.decks, backup.decks[0]] }));
    await assert.rejects(importBackup(repo, { ...backup, progress: [{ ...backup.progress[0], deckId: 'other' }] }));
    assert.equal((await repo.listDecks('lang')).length, 1);
  } finally { await repo.destroy(); }
});

test('empty decks and empty backups can be imported', async () => {
  const repo = new DeckRepository('backup-empty');
  try {
    const empty = await exportBackup(repo);
    assert.equal(await importBackup(repo, empty), 0);
    await repo.createDeck('dev', 'Empty');
    assert.equal(await importBackup(repo, await exportBackup(repo)), 1);
    assert.equal((await repo.listDecks('dev')).length, 2);
  } finally { await repo.destroy(); }
});

test('a write failure rolls back the entire import', async () => {
  const source = new DeckRepository('backup-rollback-source');
  const target = new DeckRepository('backup-rollback-target');
  try {
    const deck = await source.createDeck('lang', 'Source');
    const card = await source.saveCard(deck.id, { front: 'Q', back: 'A' });
    await source.recordReview(deck.id, card.id, false, 1000000);
    await target.createDeck('dev', 'Kept');
    const original = target.reviews.bulkAdd;
    target.reviews.bulkAdd = async () => { throw new Error('Simulated storage failure'); };
    await assert.rejects(importBackup(target, await exportBackup(source)));
    target.reviews.bulkAdd = original;
    assert.equal((await target.listDecks('lang')).length, 0);
    assert.equal((await target.listDecks('dev')).length, 1);
    assert.equal(await target.cards.count(), 0);
    assert.equal(await target.progress.count(), 0);
    assert.equal(await target.reviews.count(), 0);
  } finally { await source.destroy(); await target.destroy(); }
});
