import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DeckRepository } from '../src/data/decks.ts';
import { importCatalog } from '../src/data/catalog.ts';
import { listLibrary } from '../src/data/library.ts';
import catalog from '../src/data/Lumina-Cards-400.json' with { type:'json' };

test('all catalog decks, unique-card progress and due directions stay separate from custom copies', async t => {
	const repo = new DeckRepository(crypto.randomUUID());
	t.after(() => repo.destroy());
	await importCatalog(repo,catalog);
	const lang = await listLibrary(repo,'lang',1000000);
	const dev = await listLibrary(repo,'dev',1000000);
	assert.equal(lang.length,10);
	assert.equal(dev.length,10);
	assert.equal([...lang,...dev].reduce((n,d) => n+d.count,0),400);
	const card = catalog.cards[0];
	for (const format of ['forward_reveal','reverse_reveal']) {
		await repo.confirmReview({ ...await repo.beginReview(card.id,format), rating:'again',reviewedAt:1000000 });
	}
	const row = (await listLibrary(repo,'lang',1060000)).find(d => d.id===card.deckId);
	assert.equal(row.started,1);
	assert.equal(row.due,2);
	const custom = await repo.createDeck('lang','My copy');
	const copied = await repo.copyBuiltinCard(card.id,custom.id);
	await repo.saveCard(custom.id,{ front:'Edited',back:'Answer' },copied.id);
	await repo.deleteDeck(card.deckId);
	await assert.rejects(repo.saveCard(card.deckId,{front:'Bad',back:'Bad'},card.id));
	assert.deepEqual(await repo.catalogCards.get(card.id),{...card,source:'builtin',catalogId:catalog.catalogId});
	assert.equal((await listLibrary(repo,'lang',1060000)).find(d=>d.id===custom.id).started,0);
	await repo.deleteDeck(custom.id);
	assert.equal(await repo.catalogCards.count(),400);
});
