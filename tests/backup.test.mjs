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
    await source.confirmReview({ ...await source.beginReview(card.id, 'forward_reveal'), rating:'good', reviewedAt:1000000 });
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
      assert.equal((await target.reviewStates.get([copyCard.id, 'forward'])).dueAt, 1600000);
      assert.equal(await target.progress.count(), 0);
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
    await repo.confirmReview({ ...await repo.beginReview(card.id, 'forward_reveal'), rating:'good', reviewedAt:1000000 });
    const backup = await exportBackup(repo);
    await assert.rejects(importBackup(repo, { ...backup, decks: [...backup.decks, backup.decks[0]] }));
    await assert.rejects(importBackup(repo, { ...backup, reviewStates: [{ ...backup.reviewStates[0], deckId: 'other' }] }));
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
    await source.confirmReview({ ...await source.beginReview(card.id, 'forward_reveal'), rating:'again', reviewedAt:1000000 });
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

import { importCatalog } from '../src/data/catalog.ts';
import catalog from '../src/data/Lumina-Cards-400.json' with { type: 'json' };

test('v3 preserves profile, both directions, long intervals and history across repeated restores', async t => {
  const src = new DeckRepository(crypto.randomUUID()), dst = new DeckRepository(crypto.randomUUID());
  t.after(() => Promise.all([src.destroy(),dst.destroy()]));
  await importCatalog(src,catalog);
  const id = catalog.cards[0].id;
  let now = Date.UTC(2026,0,1);
  for (const format of ['forward_type','forward_reveal','reverse_type']) {
    await src.confirmReview({ ...await src.beginReview(id, format), reviewedAt:now, rating:'easy' });
    now = (await src.reviewStates.get([id,'forward'])).dueAt;
  }
  const backup = JSON.parse(JSON.stringify(await exportBackup(src)));
  assert.equal(backup.version,3);
  assert.equal('progress' in backup,false);
  assert.equal(backup.srsConfigs[0].weights.length,34);
  assert.ok(backup.reviewStates.some(s => s.scheduledDays > 90));
  await importBackup(dst,backup);
  await importBackup(dst,backup);
  assert.deepEqual(await exportBackup(dst),backup);
  for (const mutate of [
    b => b.srsConfigs[0].weights.pop(), b => b.srsConfigs[0].version = 'FSRS-6',
    b => b.reviews.pop(), b => b.reviews[0].direction = 'bad', b => b.reviewStates[0].difficulty = 20,
    b => b.reviewStates[0].revision++, b => b.reviewStates[0].configId = 'unknown',
    b => b.reviews[0].rating = 'again', b => b.catalogCards[0].forward.prompt = 'different',
  ]) {
    const bad = structuredClone(backup);
    mutate(bad);
    await assert.rejects(importBackup(dst,bad));
  }
  assert.deepEqual(await exportBackup(dst),backup);
  for (const repo of [src,dst]) {
    await repo.confirmReview({ ...await repo.beginReview(id, 'forward_type'), rating:'again', reviewedAt:now });
  }
  assert.deepEqual(await src.reviewStates.toArray(),await dst.reviewStates.toArray());
});

test('v2 checks the forward mirror, retains binary history and transitions only after grading', async t => {
  const repo = new DeckRepository(crypto.randomUUID());
  t.after(() => repo.destroy());
  const old = { cardId:'c',deckId:'d',intervalDays:7,dueAt:300,reviewedAt:100 };
  const b = { format:'lumina-backup',version:2,decks:[{id:'d',title:'Mine',mode:'lang',createdAt:0}],
    cards:[{id:'c',deckId:'d',front:'Hi',back:'Hello',createdAt:0}], catalogCards:[],catalogDecks:[],
    progress:[old],reviewStates:[{ ...old,direction:'forward' }],reviews:[{id:'r',cardId:'c',deckId:'d',known:true,reviewedAt:100}] };
  await assert.rejects(importBackup(repo,{ ...b, progress:[] }));
  await importBackup(repo,b);
  const [copy] = await repo.cards.toArray();
  assert.equal((await repo.reviewStates.get([copy.id,'forward'])).dueAt,300);
  await repo.confirmReview({ ...await repo.beginReview(copy.id,'forward_type'), reviewedAt:301,rating:'again' });
  const result = await exportBackup(repo);
  assert.equal(result.reviews.length,2);
  assert.equal(result.reviews.find(r => r.kind === 'srs').legacyBefore.intervalDays,7);
  assert.equal(result.reviews.find(r => 'known' in r).known,true);
  assert.equal(await repo.progress.count(),0);
});

test('built-in binary histories never merge divergent answers', async t => {
  const repo = new DeckRepository(crypto.randomUUID());
  t.after(() => repo.destroy());
  await importCatalog(repo,catalog);
  const { id:cardId, deckId } = catalog.cards[0];
  await repo.reviewStates.add({ cardId, deckId, algorithm:'legacy-v1', direction:'forward', reviewedAt:1, dueAt:5, intervalDays:1 });
  await repo.reviews.add({ id:'event-1', cardId, deckId, known:true, reviewedAt:1 });
  const backup = await exportBackup(repo);
  backup.reviews[0] = { ...backup.reviews[0], id:'event-2', known:false };
  await assert.rejects(importBackup(repo,backup));
  assert.equal(await repo.reviews.count(),1);
});
