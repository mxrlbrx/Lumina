import 'fake-indexeddb/auto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DeckRepository } from '../src/data/decks.ts';

test('decks and cards persist, are mode isolated, and can be edited', async () => {
  const repo = new DeckRepository('test-decks-edit');
  try {
    const deck = await repo.createDeck('lang', ' English ');
    await repo.createDeck('dev', 'Code');
    const card = await repo.saveCard(deck.id, { front: ' Hello ', back: ' Привет ' });
    await repo.saveCard(deck.id, { front: 'Hi', back: 'Привет!' }, card.id);
    await repo.renameDeck(deck.id, 'Words');
    const reopened = new DeckRepository('test-decks-edit');
    assert.deepEqual((await reopened.listDecks('lang')).map((item) => item.title), ['Words']);
    assert.equal((await reopened.listDecks('dev')).length, 1);
    assert.deepEqual((await reopened.listCards(deck.id)).map(({ front, back }) => ({ front, back })), [{ front: 'Hi', back: 'Привет!' }]);
    reopened.close();
  } finally { await repo.destroy(); }
});

test('deletion removes only the target and its cards and rejects invalid input', async () => {
  const repo = new DeckRepository('test-decks-delete');
  try {
    await assert.rejects(repo.createDeck('lang', '  '));
    const deck = await repo.createDeck('lang', 'One');
    const other = await repo.createDeck('lang', 'Two');
    await assert.rejects(repo.saveCard(deck.id, { front: '', back: 'Answer' }));
    const card = await repo.saveCard(deck.id, { front: 'Q', back: 'A' });
    const otherCard = await repo.saveCard(other.id, { front: 'Q2', back: 'A2' });
    await assert.rejects(repo.saveCard(deck.id, { front: 'Changed', back: 'A' }, otherCard.id));
    await repo.deleteCard(deck.id, otherCard.id);
    assert.equal((await repo.listCards(other.id)).length, 1);
    await repo.deleteCard(deck.id, card.id);
    assert.equal((await repo.listCards(deck.id)).length, 0);
    await repo.saveCard(deck.id, { front: 'Q', back: 'A' });
    await repo.deleteDeck(deck.id);
    assert.equal((await repo.listCards(deck.id)).length, 0);
    assert.equal((await repo.listCards(other.id)).length, 1);
    await assert.rejects(repo.saveCard(deck.id, { front: 'Q', back: 'A' }));
  } finally { await repo.destroy(); }
});
