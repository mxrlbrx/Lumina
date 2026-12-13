import type { CatalogCard, CatalogDeck } from './catalog.ts';
import Dexie, { type Table } from 'dexie';
import type { LearningMode } from '../store/uiStore';
import { scheduleReview, type Schedule } from './scheduling.ts';

export type Deck = { source?: 'custom'; id: string; mode: LearningMode; title: string; createdAt: number };
export type Card = { source?: 'custom'; contentNeedsReview?: boolean; content?: Pick<CatalogCard, 'kind' | 'level' | 'forward' | 'reverse' | 'example' | 'explanation'>; id: string; deckId: string; front: string; back: string; createdAt: number };
export type CardProgress = Schedule & { cardId: string; deckId: string; reviewedAt: number };
export type CardDirection = 'forward' | 'reverse';
export type ReviewState = CardProgress & { direction: CardDirection };
export type Review = { id: string; cardId: string; deckId: string; known: boolean; reviewedAt: number };
type CardInput = { front: string; back: string };

export class DeckRepository extends Dexie {
	decks!: Table<Deck, string>;
	cards!: Table<Card, string>;
	progress!: Table<CardProgress, string>;
	reviewStates!: Table<ReviewState, [string, CardDirection]>;
	catalogDecks!: Table<CatalogDeck, string>;
	catalogCards!: Table<CatalogCard, string>;
	reviews!: Table<Review, string>;

	constructor(name = 'lumina-decks') {
		super(name);
		this.version(1).stores({ decks: 'id, mode', cards: 'id, deckId' });
		this.version(2).stores({ decks: 'id, mode', cards: 'id, deckId', progress: 'cardId, deckId, dueAt', reviews: 'id, cardId, deckId, reviewedAt' });
		this.version(3).stores({ reviewStates: '[cardId+direction], deckId, dueAt, cardId', catalogDecks: 'id, track', catalogCards: 'id, &contentKey, deckId, track' }).upgrade(async (tx) => {
			await tx.table('decks').toCollection().modify({ source: 'custom' });
			await tx.table('cards').toCollection().modify({ source: 'custom' });
			const progress = await tx.table('progress').toArray() as CardProgress[];
			await tx.table('reviewStates').bulkAdd(progress.map((entry) => ({ ...entry, direction: 'forward' })));
		});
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
		const deck: Deck = { source: 'custom', id: crypto.randomUUID(), mode, title: cleanTitle, createdAt: Date.now() };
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
			const card: Card = { ...(existing?.content ? { content: existing.content, contentNeedsReview: existing.contentNeedsReview || front !== existing.front || back !== existing.back } : {}), source: 'custom', id: existing?.id ?? crypto.randomUUID(), deckId, front, back, createdAt: existing?.createdAt ?? Date.now() };
			await this.cards.put(card);
			return card;
		});
	}
	async copyBuiltinCard(cardId: string, deckId: string) {
		return this.transaction('rw', [this.catalogCards, this.decks, this.cards], async () => {
			const original = await this.catalogCards.get(cardId);
			const deck = await this.decks.get(deckId);
			if (!original || !deck || (original.track === 'en' ? 'lang' : 'dev') !== deck.mode) throw new Error('Invalid destination');
			const { kind, level, forward, reverse, example, explanation } = original;
			const card: Card = { source:'custom', id:crypto.randomUUID(), deckId, createdAt:Date.now(), front:forward.prompt, back:forward.answer, content:{kind,level,forward,reverse,example,explanation} };
			await this.cards.add(card);
			return card;
		});
	}
	async deleteCard(deckId: string, id: string) {
		return this.transaction('rw', this.cards, this.progress, this.reviewStates, this.reviews, async () => {
			const card = await this.cards.get(id);
			if (card?.deckId === deckId) {
				await this.cards.delete(id);
				await this.progress.delete(id);
				await this.reviewStates.where('cardId').equals(id).delete();
				await this.reviews.where('cardId').equals(id).delete();
			}
		});
	}
	async deleteDeck(id: string) {
		return this.transaction('rw', [this.decks, this.cards, this.progress, this.reviewStates, this.reviews], async () => {
			if (!(await this.decks.get(id))) return;
			await this.cards.where('deckId').equals(id).delete();
			await this.progress.where('deckId').equals(id).delete();
			await this.reviewStates.where('deckId').equals(id).delete();
			await this.reviews.where('deckId').equals(id).delete();
			await this.decks.delete(id);
		});
	}
	async recordReview(deckId: string, cardId: string, known: boolean, now = Date.now()) {
		return this.transaction('rw', this.cards, this.progress, this.reviewStates, this.reviews, async () => {
			const card = await this.cards.get(cardId);
			if (!card || card.deckId !== deckId) throw new Error('Card not found');
			const previous = await this.progress.get(cardId);
			const progress: CardProgress = { cardId, deckId, reviewedAt: now, ...scheduleReview(previous, known, now) };
			await this.progress.put(progress);
			await this.reviewStates.put({ ...progress, direction: 'forward' });
			await this.reviews.add({ id: crypto.randomUUID(), cardId, deckId, known, reviewedAt: now });
			return progress;
		});
	}
	async destroy() { await this.delete(); }
}
export const deckRepository = new DeckRepository();
