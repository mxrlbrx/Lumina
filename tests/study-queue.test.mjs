import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DeckRepository } from '../src/data/decks.ts';
import { planStudy, studyDay } from '../src/data/study-queue.ts';
import { importCatalog } from '../src/data/catalog.ts';
import catalog from '../src/data/Lumina-Cards-400.json' with { type: 'json' };

const now = +new Date(2026, 0, 1, 23, 58);

test('due first, skip an adjacent representation when possible, and wait for the next exact deadline', async t => {
  const repo = new DeckRepository(crypto.randomUUID());
  t.after(() => repo.destroy());
  await importCatalog(repo,catalog);
  const c = catalog.cards[0], d = catalog.cards.find(card => card.deckId === c.deckId && card.id !== c.id);
  for (const [card, format] of [[c,'forward_reveal'],[c,'reverse_type'],[d,'forward_type']]) {
    const attempt = await repo.beginReview(card.id,format);
    await repo.confirmReview({ ...attempt, rating:'again', reviewedAt:now });
  }
  const input = await repo.studyDeck(c.deckId,'lang',now);
  const later = now + 60000;
  assert.equal(planStudy(input,'mixed',now).nextAt,later);
  const task = planStudy(input,'mixed',later,c.id).task;
  assert.equal(task.card.id,d.id);
  const attempt = await repo.beginReview(task.card.id,task.format);
  await repo.confirmReview({ ...attempt, rating:'good', reviewedAt:later });
  assert.equal(await repo.reviews.count(),4);
  assert.equal((await repo.reviewStates.get([c.id,'reverse'])).revision,1);
});

test('one slot remains across connections, duplicate retry is free, reviews bypass the limit and midnight resets it', async t => {
  const a = new DeckRepository(crypto.randomUUID()), b = new DeckRepository(a.name);
  t.after(async () => { b.close(); await a.destroy(); });
  const deck = await a.createDeck('lang','Words');
  const cards = [];
  for (let i=0;i<21;i++) cards.push(await a.saveCard(deck.id,{front:'Q'+i,back:'A'+i}));
  const grade = async card => ({ ...await a.beginReview(card.id,'forward_type'), rating:'again', reviewedAt:now });
  for (const card of cards.slice(0,19)) await a.confirmReview(await grade(card));
  const commands = await Promise.all(cards.slice(19).map(grade));
  const results = await Promise.allSettled([a.confirmReview(commands[0]),b.confirmReview(commands[1])]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length,1);
  const winner = results.findIndex(r => r.status === 'fulfilled');
  await b.confirmReview(commands[winner]);
  assert.equal((await b.studyDeck(deck.id,'lang',now)).introduced,20);
  assert.equal(planStudy(await b.studyDeck(deck.id,'lang',now),'reverse_reveal',now).task,undefined);
  await b.confirmReview({ ...await b.beginReview(cards[0].id,'forward_reveal'), rating:'good',reviewedAt:now+60000 });
  const midnight = studyDay(now).end;
  assert.equal(studyDay(midnight).start,midnight);
  assert.equal((await b.studyDeck(deck.id,'lang',midnight)).introduced,0);
  await b.confirmReview({ ...commands[1-winner],reviewedAt:midnight });
  assert.equal(await b.reviews.count(),22);
});

test('all four formats are selectable and empty or unsupported directions produce no task', async t => {
  const repo = new DeckRepository(crypto.randomUUID());
  t.after(() => repo.destroy());
  await importCatalog(repo,catalog);
  const c = catalog.cards[0];
  const data = await repo.studyDeck(c.deckId,'lang',now);
  for (const format of ['forward_reveal','forward_type','reverse_reveal','reverse_type']) {
    assert.equal(planStudy(data,format,now).task.format,format);
  }
  assert.equal(await repo.studyDeck(c.deckId,'dev',now),undefined);
  const d = await repo.createDeck('lang','Empty');
  assert.equal(planStudy(await repo.studyDeck(d.id,'lang',now),'mixed',now).task,undefined);
  await repo.saveCard(d.id,{ front:'Same',back:'Same' });
  assert.equal(planStudy(await repo.studyDeck(d.id,'lang',now),'reverse_type',now).task,undefined);
  assert.equal(planStudy(await repo.studyDeck(d.id,'lang',now),'mixed',now).task.raw,true);
});

test('checking and previewing leave storage unchanged, then the explicit grade is stored once', async t => {
  const { prepareStudyAnswer, confirmStudyAnswer } = await import('../src/data/study-session.ts');
  const repo = new DeckRepository(crypto.randomUUID());
  t.after(() => repo.destroy());
  await importCatalog(repo,catalog);
  const c = catalog.cards[0];
  const attempt = await repo.beginReview(c.id,'forward_type');
  const task = { cardId:c.id,deckId:c.deckId,direction:'forward',algorithm:'new' };
  const reveal = await prepareStudyAnswer(attempt, task, now);
  const checked = await prepareStudyAnswer(attempt, task, now, c.forward.answer);
  assert.equal(checked.result.status,'correct');
  assert.equal(reveal.result,undefined);
  assert.equal(await repo.reviewStates.count(),0);
  assert.equal(await repo.reviews.count(),0);
  const command = confirmStudyAnswer(attempt,'hard',now,checked.result);
  await repo.confirmReview(command);
  await repo.confirmReview(command);
  assert.equal(await repo.reviews.count(),1);
  assert.equal((await repo.reviewStates.get([c.id,'forward'])).dueAt, now + checked.preview.hard.intervalMs);
});
