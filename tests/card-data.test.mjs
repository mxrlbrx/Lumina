import 'fake-indexeddb/auto';
import Dexie from 'dexie';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DeckRepository } from '../src/data/decks.ts';

test('version 2 data migrates once to independent forward review states', async () => {
  const name = 'direction-migration';
  const old = new Dexie(name);
  old.version(2).stores({ decks: 'id, mode', cards: 'id, deckId', progress: 'cardId, deckId, dueAt', reviews: 'id, cardId, deckId, reviewedAt' });
  await old.table('decks').add({id:'deck', mode:'lang', title:'Mine', createdAt:1});
  await old.table('cards').add({id:'card', deckId:'deck', front:'Q', back:'A', createdAt:1});
  await old.table('progress').add({cardId:'card', deckId:'deck', intervalDays:3, dueAt:30, reviewedAt:20});
  await old.table('reviews').add({id:'event', cardId:'card', deckId:'deck', known:true, reviewedAt:20});
  old.close();
  const repo = new DeckRepository(name);
  try {
    assert.equal((await repo.reviewStates.get(['card', 'forward'])).dueAt, 30);
    assert.equal(await repo.reviewStates.get(['card', 'reverse']), undefined);
    assert.equal((await repo.cards.get('card')).front, 'Q');
    assert.equal((await repo.reviews.get('event')).known, true);
    repo.close(); await repo.open();
    assert.equal(await repo.reviewStates.count(), 1);
  } finally { await repo.destroy(); }
});
import { importCatalog } from '../src/data/catalog.ts';

const sampleCatalog = () => ({ schemaVersion: 1, catalogId: 'starter', baseLanguage: 'ru', deckCount: 1, cardCount: 1, tracks: [{ id:'en', title:'English', targetLanguage:'en', cardCount:1 }], presentationModes: [ {id:'forward_reveal',direction:'forward',interaction:'reveal'}, {id:'forward_type',direction:'forward',interaction:'type'}, {id:'reverse_reveal',direction:'reverse',interaction:'reveal'}, {id:'reverse_type',direction:'reverse',interaction:'type'} ], decks: [{id:'builtin-deck',track:'en',title:'Words',level:'A1',order:1,cardCount:1}], cards: [{ id:'builtin-card',deckId:'builtin-deck',track:'en',order:1,level:'A1',kind:'vocabulary',contentKey:'en:hello', forward:{ prompt:'привет',promptFormat:'text',instruction:'Answer',answer:'hello',answerType:'english_text',acceptedAnswers:['hello'],grading:'text_with_review' }, reverse:{ prompt:'hello',promptFormat:'text',instruction:'Answer',answer:'привет',answerType:'russian_text',acceptedAnswers:['привет'],grading:'text_with_review' }}] });

test('catalog import is atomic and repeatable and never overwrites a custom card', async () => {
  const repo = new DeckRepository('catalog-test');
  try {
    const sample = sampleCatalog();
    await importCatalog(repo, sample);
    await importCatalog(repo, sample);
    assert.equal(await repo.catalogCards.count(), 1);
    assert.equal(await repo.catalogDecks.count(), 1);
    const broken = sampleCatalog(); broken.cards[0].deckId = 'missing';
    await assert.rejects(importCatalog(repo, broken));
    assert.equal(await repo.catalogCards.count(), 1);
    const custom = await repo.createDeck('lang', 'Custom');
    await repo.saveCard(custom.id, {front:'x',back:'y'}, 'missing').catch(() => {});
    const conflict = sampleCatalog(); conflict.decks[0].id = custom.id; conflict.cards[0].deckId = custom.id;
    await assert.rejects(importCatalog(repo, conflict));
    assert.equal((await repo.decks.get(custom.id)).title, 'Custom');
  } finally { await repo.destroy(); }
});
import { exportBackup, importBackup } from '../src/data/backup.ts';

test('backup v2 restores built-in content and directional state without duplicating it', async () => {
 const source = new DeckRepository('catalog-backup-source');
 const target = new DeckRepository('catalog-backup-target');
 try {
  await importCatalog(source, sampleCatalog());
  await source.reviewStates.add({ cardId:'builtin-card', deckId:'builtin-deck', algorithm:'legacy-v1', direction:'reverse', dueAt:30, reviewedAt:20, intervalDays:3 });
  const { decks, cards, catalogDecks, catalogCards, reviews, reviewStates } = await exportBackup(source);
  const backup = { format:'lumina-backup', version:2, decks, cards, catalogDecks, catalogCards, reviews, progress:[],
    reviewStates: reviewStates.map(({cardId,deckId,direction,dueAt,reviewedAt,intervalDays}) => ({cardId,deckId,direction,dueAt,reviewedAt,intervalDays})) };
  await importBackup(target, backup); await importBackup(target, backup);
  assert.equal(await target.catalogCards.count(), 1);
  assert.equal((await target.reviewStates.get(['builtin-card','reverse'])).dueAt, 30);
  assert.equal(await target.reviewStates.count(), 1);
 } finally { await source.destroy(); await target.destroy(); }
});

test('v1 backups restore legacy custom data into forward state', async () => {
 const repo = new DeckRepository('v1-backup-test');
 const backup = { format:'lumina-backup', version:1, decks:[{id:'d',mode:'lang',title:'Mine',createdAt:1}], cards:[{id:'c',deckId:'d',front:'Q',back:'A',createdAt:1}], progress:[{cardId:'c',deckId:'d',intervalDays:1,dueAt:30,reviewedAt:20}], reviews:[] };
 try {
  await importBackup(repo, backup);
  const [card] = await repo.cards.toArray();
  assert.equal((await repo.reviewStates.get([card.id,'forward'])).dueAt,30);
  assert.equal(await repo.reviewStates.get([card.id,'reverse']),undefined);
 } finally { await repo.destroy(); }
});
test('catalog rejects invalid grading and reordered duplicate records without writes', async () => {
 const repo = new DeckRepository('catalog-validation');
 try {
  const invalid = sampleCatalog(); invalid.cards[0].forward.grading = 'self_review';
  await assert.rejects(importCatalog(repo, invalid));
  const dupe = sampleCatalog(); dupe.cards.push({...dupe.cards[0],id:'second',contentKey:'en:second'}); dupe.cardCount=2; dupe.decks[0].cardCount=2; dupe.tracks[0].cardCount=2;
  await assert.rejects(importCatalog(repo, dupe));
  assert.equal(await repo.catalogCards.count(),0);
 } finally {await repo.destroy();}
});
test('catalog updates reject a moved card or changed content key without destroying progress', async () => {
 const repo = new DeckRepository('catalog-updates');
 try {
  const catalog=sampleCatalog(); await importCatalog(repo,catalog);
  await repo.reviewStates.add({cardId:'builtin-card',deckId:'builtin-deck',direction:'forward',intervalDays:1,dueAt:30,reviewedAt:20});
  const changed=sampleCatalog(); changed.cards[0].contentKey='en:changed';
  await assert.rejects(importCatalog(repo,changed));
  assert.equal((await repo.reviewStates.get(['builtin-card','forward'])).dueAt,30);
  assert.equal((await repo.catalogCards.get('builtin-card')).contentKey,'en:hello');
 } finally {await repo.destroy();}
});
test('a builtin card can be copied to a custom deck without modifying the original', async () => {
 const repo = new DeckRepository('catalog-copy');
 try {
  await importCatalog(repo,sampleCatalog());
  const deck=await repo.createDeck('lang','Mine');
  const copy=await repo.copyBuiltinCard('builtin-card',deck.id);
  assert.notEqual(copy.id,'builtin-card');
  assert.equal(copy.source,'custom');
  assert.equal(copy.content.forward.answer,'hello');
  await repo.saveCard(deck.id,{front:'Edited',back:'New'},copy.id);
  assert.equal((await repo.catalogCards.get('builtin-card')).forward.answer,'hello');
 } finally {await repo.destroy();}
});
test('restoring conflicting builtin progress fails atomically', async () => {
 const source=new DeckRepository('conflict-src'), target=new DeckRepository('conflict-dst');
 try {
  await importCatalog(source,sampleCatalog()); await importCatalog(target,sampleCatalog());
  await source.reviewStates.add({cardId:'builtin-card',deckId:'builtin-deck',algorithm:'legacy-v1',direction:'reverse',intervalDays:1,dueAt:30,reviewedAt:20});
  await target.reviewStates.add({cardId:'builtin-card',deckId:'builtin-deck',algorithm:'legacy-v1',direction:'reverse',intervalDays:3,dueAt:90,reviewedAt:40});
  await assert.rejects(importBackup(target,await exportBackup(source)));
  assert.equal((await target.reviewStates.get(['builtin-card','reverse'])).dueAt,90);
 } finally {await source.destroy(); await target.destroy();}
});
test('editing a builtin copy preserves structured information', async () => {
 const repo=new DeckRepository('copy-edit');
 try {
  await importCatalog(repo,sampleCatalog()); const deck=await repo.createDeck('lang','Mine');
  const copy=await repo.copyBuiltinCard('builtin-card',deck.id);
  await repo.saveCard(deck.id,{front:'Edited',back:'New'},copy.id);
  assert.ok((await repo.cards.get(copy.id)).content);
 } finally {await repo.destroy();}
});
test('catalog update cannot silently remove existing records', async () => {
 const repo=new DeckRepository('catalog-removal');
 try {
  const original=sampleCatalog(); await importCatalog(repo,original);
  const update=sampleCatalog(); update.cards=[];update.cardCount=0;update.decks[0].cardCount=0;update.tracks[0].cardCount=0;
  await assert.rejects(importCatalog(repo,update));
  assert.equal(await repo.catalogCards.count(),1);
  assert.equal((await exportBackup(repo)).catalogCards.length,1);
 } finally {await repo.destroy();}
});
test('catalog import rejects a custom card with the same ID without altering it', async () => {
 const repo=new DeckRepository('custom-card-conflict');
 try {
  const deck=await repo.createDeck('lang','Mine');
  await repo.cards.add({id:'builtin-card',deckId:deck.id,front:'keep',back:'safe',createdAt:1,source:'custom'});
  await assert.rejects(importCatalog(repo,sampleCatalog()));
  assert.equal((await repo.cards.get('builtin-card')).front,'keep');
  assert.equal(await repo.catalogDecks.count(),0);
 } finally {await repo.destroy();}
});
