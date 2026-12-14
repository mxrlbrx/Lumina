import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DeckRepository } from '../src/data/decks.ts';
import { importCatalog } from '../src/data/catalog.ts';
import catalog from '../src/data/Lumina-Cards-400.json' with { type: 'json' };

const now = Date.UTC(2026, 0, 1);
const old = { cardId:'c', deckId:'d', intervalDays:3, reviewedAt:now - 1000, dueAt:now + 30000 };
const event = { id:'old', cardId:'c', deckId:'d', known:false, reviewedAt:old.reviewedAt };

async function v3(t, conflict = false) {
  const name = crypto.randomUUID();
  const db = new Dexie(name);
  db.version(3).stores({ decks:'id, mode', cards:'id, deckId', reviews:'id, cardId, deckId, reviewedAt',
    progress:'cardId, deckId, dueAt', reviewStates:'[cardId+direction], deckId, dueAt, cardId',
    catalogDecks:'id, track', catalogCards:'id, &contentKey, deckId, track' });
  await db.table('decks').add({id:'d', title:'Mine', mode:'lang', createdAt:1});
  await db.table('cards').add({id:'c', deckId:'d', front:'Q', back:'A', createdAt:1});
  await db.table('progress').add(old);
  await db.table('reviews').add(event);
  await db.table('reviewStates').add({ ...old, direction:'reverse' });
  if (conflict) await db.table('reviewStates').add({ ...old, direction:'forward', dueAt:now });
  db.close();
  const repo = new DeckRepository(name);
  t.after(() => repo.destroy());
  return repo;
}

test('v4 preserves both deadlines, converts only on confirmation and ignores stale progress', async t => {
  const repo = await v3(t);
  await repo.open();
  assert.equal(repo.verno, 4);
  const forward = await repo.reviewStates.get(['c','forward']);
  assert.deepEqual(forward, { ...old, direction:'forward', algorithm:'legacy-v1' });
  const reverse = await repo.reviewStates.get(['c','reverse']);
  assert.equal(reverse.dueAt, old.dueAt);
  const attempt = await repo.beginReview('c', 'forward_reveal');
  assert.deepEqual(await repo.reviews.toArray(), [event]);
  const command = { ...attempt, reviewedAt:now, rating:'good' };
  const saved = await repo.confirmReview(command);
  assert.deepEqual(saved.legacyBefore, { intervalDays:3, reviewedAt:old.reviewedAt, dueAt:old.dueAt });
  repo.close();
  await repo.open();
  assert.equal((await repo.reviewStates.get(['c','forward'])).dueAt, now + 600000);
  assert.deepEqual(await repo.progress.get('c'), old);
  assert.deepEqual(await repo.reviewStates.get(['c','reverse']), reverse);
  assert.deepEqual(await repo.reviews.get('old'), event);
  assert.equal(await repo.reviews.count(), 2);
  await assert.rejects(repo.beginReview('c','reverse_type'));
});

test('conflicting migration rolls back and leaves the original database readable', async t => {
  const repo = await v3(t, true);
  await assert.rejects(repo.open(), /conflict/i);
  const dump = await repo.recoverySnapshot();
  assert.equal(dump.version, 3);
  assert.match(dump.reason, /\["c","forward"\]/);
  assert.deepEqual(dump.tables.progress, [old]);
  assert.equal(dump.tables.reviewStates.length, 2);
  assert.deepEqual(dump.tables.reviews, [event]);
});

test('two connections: idempotent retry, conflicting command and stale revision', async t => {
  const repo = await v3(t);
  const other = new DeckRepository(repo.name);
  t.after(() => other.close());
  const attempt = await repo.beginReview('c','forward_type');
  const same = { ...attempt, rating:'easy', reviewedAt:now };
  const stale = await other.beginReview('c','forward_reveal');
  const [a,b] = await Promise.all([repo.confirmReview(same), other.confirmReview(same)]);
  assert.deepEqual(a,b);
  for (const change of [{rating:'hard'}, {cardId:'different'}, {format:'reverse_type', direction:'reverse'}, {reviewedAt:now+1}]) {
    await assert.rejects(other.confirmReview({ ...same, ...change }));
  }
  await assert.rejects(other.confirmReview({ ...stale, rating:'again', reviewedAt:now }));
  const next = await other.beginReview('c','forward_reveal');
  const results = await Promise.allSettled([repo,other].map(db => db.confirmReview({
    ...next, id:crypto.randomUUID(), rating:'again', reviewedAt:now + 1,
  })));
  assert.equal(results.filter(r => r.status === 'fulfilled').length,1);
  assert.deepEqual(await repo.confirmReview(same), a);
  assert.equal((await repo.reviewStates.get(['c','forward'])).revision,2);
  assert.equal(await repo.reviews.count(),3);
});

test('failed state write rolls back event and allows the same command to retry, edits invalidate snapshots', async t => {
  const repo = await v3(t);
  const input = { ...await repo.beginReview('c','forward_type'), rating:'good', reviewedAt:now };
  const put = repo.reviewStates.put;
  repo.reviewStates.put = () => { throw Error('quota'); };
  await assert.rejects(repo.confirmReview(input), /quota/);
  repo.reviewStates.put = put;
  assert.equal(await repo.reviews.count(),1);
  assert.equal((await repo.reviewStates.get(['c','forward'])).dueAt,old.dueAt);
  await repo.confirmReview(input);
  const next = await repo.beginReview('c','forward_type');
  await repo.saveCard('d',{front:'edited',back:'A'},'c');
  await assert.rejects(repo.confirmReview({ ...next, rating:'good', reviewedAt:now+1 }));
  assert.equal(await repo.reviews.count(),2);
});

test('builtin reveal and type share one revision per direction and catalog reimport preserves history', async t => {
  const repo = new DeckRepository(crypto.randomUUID());
  t.after(() => repo.destroy());
  await importCatalog(repo,catalog);
  const card = catalog.cards[0];
  for (const format of ['forward_type','reverse_reveal','forward_reveal']) {
    const attempt = await repo.beginReview(card.id, format);
    await repo.confirmReview({ ...attempt, rating:'good', reviewedAt:now });
  }
  await importCatalog(repo,catalog);
  assert.equal((await repo.reviewStates.get([card.id,'forward'])).revision,2);
  assert.equal((await repo.reviewStates.get([card.id,'reverse'])).revision,1);
  assert.equal(await repo.catalogCards.count(),400);
  assert.equal(await repo.reviewStates.count(),2);
  assert.equal(await repo.reviews.count(),3);
  assert.equal(await repo.progress.count(),0);
});

import * as review from '../src/data/review.ts';

test('existing self-review screen grades identical sides and checks the exact displayed text', async t => {
  const repo = new DeckRepository(crypto.randomUUID());
  t.after(() => repo.destroy());
  const deck = await repo.createDeck('lang','Words');
  const c = await repo.saveCard(deck.id,{ front:'menu',back:'menu' });
  const result = await repo.confirmReview({ ...review.studyAttempt(c, 'lang'), reviewedAt:now, rating:'good' });
  assert.equal(result.rating,'good');
  const edited = await repo.saveCard(deck.id,{ front:'Menu item', back:'menu' },c.id);
  const attempt = review.studyAttempt(edited,'lang',await repo.reviewStates.get([c.id,'forward']));
  await repo.saveCard(deck.id,{ front:'MENU item', back:'menu' },c.id);
  await assert.rejects(repo.confirmReview({ ...attempt, rating:'good',reviewedAt:now+1 }),review.ReviewConflict);
  assert.equal(await repo.reviews.count(),1);
});

test('reopening v3 clients cannot overwrite v4 memory and history even after automatic schema patching', async t => {
  const repo = await v3(t);
  await repo.confirmReview({ ...await repo.beginReview('c','forward_type'), rating:'good', reviewedAt:now });
  const state = await repo.reviewStates.get(['c','forward']);
  const stale = new Dexie(repo.name);
  stale.version(3).stores({ decks:'id, mode', cards:'id, deckId', reviews:'id, cardId, deckId, reviewedAt',
    progress:'cardId, deckId, dueAt', reviewStates:'[cardId+direction], deckId, dueAt, cardId',
    catalogDecks:'id, track', catalogCards:'id, &contentKey, deckId, track' });
  try {
    await stale.open();
      await stale.transaction('rw', stale.cards, stale.progress, stale.reviewStates, stale.reviews, async () => {
        await stale.progress.put(old);
        await stale.reviewStates.put({ ...old, direction:'forward' });
        await stale.reviews.add({ ...event, id:'stale' });
      });
  } finally { stale.close(); }
  await repo.open();
  assert.deepEqual(await repo.reviewStates.get(['c','forward']),state);
  assert.equal(await repo.reviews.count(),2);
});
