import Dexie, { type Table } from 'dexie';
import type { LearningMode } from '../store/uiStore';

export type Deck = { id: string; mode: LearningMode; title: string; createdAt: number };
export type Card = { id: string; deckId: string; front: string; back: string; createdAt: number };
type CardInput = { front: string; back: string };

export class DeckRepository extends Dexie {
	decks!: Table<Deck, string>;
	cards!: Table<Card, string>;

	constructor(name = 'lumina-decks') {
		super(name);
		this.version(1).stores({ decks: 'id, mode', cards: 'id, deckId' });
	}

	async listDecks(mode: LearningMode) {
		return (await this.decks.where('mode').equals(mode).toArray()).sort((a, b) => a.createdAt - b.createdAt);
	}
	async listCards(deckId: string) {
		return (await this.cards.where('deckId').equals(deckId).toArray()).sort((a, b) => a.createdAt - b.createdAt);
	}
	async createDeck(mode: LearningMode, title: string) {
		const cleanTitle = title.trim();
		if (!cleanTitle) throw new Error('Empty deck title');
		const deck: Deck = { id: crypto.randomUUID(), mode, title: cleanTitle, createdAt: Date.now() };
		await this.decks.add(deck);
		return deck;
	}
	async renameDeck(id: string, title: string) {
		const cleanTitle = title.trim();
		if (!cleanTitle || !(await this.decks.update(id, { title: cleanTitle }))) throw new Error('Invalid deck');
	}
	async saveCard(deckId: string, input: CardInput, id?: string) {
		const front = input.front.trim();
		const back = input.back.trim();
		if (!front || !back) throw new Error('Empty card');
		return this.transaction('rw', this.decks, this.cards, async () => {
			if (!(await this.decks.get(deckId))) throw new Error('Deck not found');
			const existing = id ? await this.cards.get(id) : undefined;
			if (id && (!existing || existing.deckId !== deckId)) throw new Error('Card not found');
			const card: Card = { id: existing?.id ?? crypto.randomUUID(), deckId, front, back, createdAt: existing?.createdAt ?? Date.now() };
			await this.cards.put(card);
			return card;
		});
	}
	async deleteCard(deckId: string, id: string) {
		return this.transaction('rw', this.cards, async () => {
			const card = await this.cards.get(id);
			if (card?.deckId === deckId) await this.cards.delete(id);
		});
	}
	async deleteDeck(id: string) {
		return this.transaction('rw', this.decks, this.cards, async () => {
			await this.cards.where('deckId').equals(id).delete();
			await this.decks.delete(id);
		});
	}
	async destroy() { await this.delete(); }
}
export const deckRepository = new DeckRepository();
