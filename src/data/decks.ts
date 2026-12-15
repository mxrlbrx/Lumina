import type { CatalogCard, CatalogDeck } from './catalog.ts';
import Dexie, { type Table } from 'dexie';
import type { LearningMode } from '../store/uiStore';
import { initial, type Schedule, type CardDirection, type ReviewState } from './scheduling.ts';
import { ReviewConflict, createAttempt, expectedVersion, equalData, reviewEvent, type Confirmation, type ReviewEvent } from './review.ts';
import { createPresentation, type CardFormat } from './card-presentation.ts';
import { newTasksPerDay, studyDay, type StudyDeckData } from './study-queue.ts';
import { migrateSchedules } from './migrate-schedules.ts';
export type { CardDirection, ReviewState } from './scheduling.ts';

export type Deck = { source?: 'custom'; id: string; mode: LearningMode; title: string; createdAt: number };
export type Card = { source?: 'custom'; contentNeedsReview?: boolean; content?: Pick<CatalogCard, 'kind' | 'level' | 'forward' | 'reverse' | 'example' | 'explanation'>; id: string; deckId: string; front: string; back: string; createdAt: number };
export type CardProgress = Schedule & { cardId: string; deckId: string; reviewedAt: number };
export type Review = ReviewEvent | { id: string; cardId: string; deckId: string; known: boolean; reviewedAt: number };
type CardInput = { front: string; back: string };

export class StudyLimitReached extends Error {}

export class DeckRepository extends Dexie {
	decks!: Table<Deck, string>;
	cards!: Table<Card, string>;
	progress!: Table<CardProgress, string>;
	reviewStates!: Table<ReviewState, [string, CardDirection]>;
	catalogDecks!: Table<CatalogDeck, string>;
	catalogCards!: Table<CatalogCard, string>;
	reviews!: Table<Review, string>;

	migrationError?: string;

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
		// Dexie can recreate missing v3 stores if an outdated client reopens the DB.
		// Both authoritative stores need distinct names, even after such a repair.
		this.version(4).stores({
			reviews: null, reviewStates: null,
			reviewEvents: 'id, cardId, deckId, reviewedAt',
			reviewStatesV4: '[cardId+direction], deckId, dueAt, cardId',
		}).upgrade(async tx => {
			try { await migrateSchedules(tx); }
			catch (error) {
				this.migrationError = error instanceof Error ? error.message : 'Migration failed';
				throw error;
			}
		});
		this.reviewStates = this.table('reviewStatesV4');
		this.reviews = this.table('reviewEvents');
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
	async recoverySnapshot() {
		// Dynamic schema: never upgrade or recreate a failed database during recovery.
		const db = new Dexie(this.name);
		try {
			await db.open();
			return await db.transaction('r', db.tables, async () => {
				const tables: Record<string, unknown[]> = {};
				for (const table of db.tables) tables[table.name] = await table.toArray();
				return { format: 'lumina-recovery', reason: this.migrationError, version: db.verno, tables };
			});
		} finally { db.close(); }
	}

	private async material(cardId: string) {
		const custom = await this.cards.get(cardId);
		const builtin = await this.catalogCards.get(cardId);
		if (custom && !builtin) {
			const deck = await this.decks.get(custom.deckId);
			if (deck) return { card: custom, mode: deck.mode };
		}
		if (builtin && !custom && (await this.catalogDecks.get(builtin.deckId))?.track === builtin.track) {
			return { card: builtin, mode: undefined };
		}
		throw new ReviewConflict('Card not found or conflicting owner');
	}

	private async introducedToday(now: number) {
		const { start, end } = studyDay(now);
		const first = await this.reviews.where('reviewedAt').between(start, end, true, false)
			.filter(r => 'kind' in r && r.revision === 1 && !r.legacyBefore).toArray();
		return new Set(first.map(r => 'direction' in r && JSON.stringify([r.cardId, r.direction]))).size;
	}

	async studyDeck(id: string, mode: LearningMode, now: number): Promise<StudyDeckData | undefined> {
		return this.transaction('r', [this.decks, this.cards, this.catalogDecks, this.catalogCards, this.reviewStates, this.reviews], async () => {
			const custom = await this.decks.get(id);
			const builtin = await this.catalogDecks.get(id);
			if (custom && builtin) throw new ReviewConflict('Conflicting deck');
			const cards = custom?.mode === mode ? await this.listCards(id)
				: builtin?.track === (mode === 'lang' ? 'en' : 'js')
					? (await this.catalogCards.where('deckId').equals(id).toArray()).sort((a,b) => a.order - b.order)
					: undefined;
			if (!cards) return undefined;
			return {
				mode, cards, states: await this.reviewStates.where('deckId').equals(id).toArray(),
				introduced: await this.introducedToday(now),
			};
		});
	}

	async beginReview(cardId: string, format: CardFormat) {
		return this.transaction('r', [this.cards, this.decks, this.catalogCards, this.catalogDecks, this.reviewStates], async () => {
			const { card, mode } = await this.material(cardId);
			const state = await this.reviewStates.get([cardId, format.startsWith('forward_') ? 'forward' : 'reverse']);
			return createAttempt(card, mode, format, state);
		});
	}

	async confirmReview(input: Confirmation): Promise<ReviewEvent> {
		const command = structuredClone(input);
		const event = reviewEvent(command);
		const engine = await (await import('./fsrs-adapter.ts')).getEngine();
		return this.transaction('rw', [this.cards, this.decks, this.catalogCards, this.catalogDecks, this.reviewStates, this.reviews], async () => {
			const prior = await this.reviews.get(event.id);
			if (prior) {
				if (!equalData(prior, event)) throw new Error('Review ID conflict');
				return event;
			}
			const { card, mode } = await this.material(event.cardId);
			let current;
			try {
				current = 'front' in command.presentation && 'front' in card && event.format === 'forward_reveal'
					? { front: card.front, back: card.back, mode }
					: createPresentation(card, event.format, mode);
			} catch { throw new ReviewConflict('Presentation no longer available'); }
			if (card.deckId !== event.deckId || !equalData(current, command.presentation)) throw new ReviewConflict('Card changed');
			const previous = await this.reviewStates.get([card.id, event.direction]);
			if (!equalData(expectedVersion(previous), command.expected) || (previous && previous.deckId !== card.deckId)) throw new ReviewConflict('Stale review');
			if (!previous && await this.introducedToday(event.reviewedAt) >= newTasksPerDay) throw new StudyLimitReached('Daily new task limit');
			const next = engine.apply(previous ?? initial(event, event.reviewedAt), event.rating, event.reviewedAt);
			await this.reviews.add(event);
			await this.reviewStates.put(next);
			return event;
		});
	}

	async destroy() { await this.delete(); }
}
export const deckRepository = new DeckRepository();
