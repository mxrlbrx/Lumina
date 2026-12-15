import type { DeckRepository } from './decks.ts';
import { createPresentation } from './card-presentation.ts';
import type { LearningMode } from '../store/uiStore';

export async function listLibrary(repo: DeckRepository, mode: LearningMode, now: number) {
	return repo.transaction('r', [repo.decks, repo.cards, repo.catalogDecks, repo.catalogCards, repo.reviewStates], async () => {
		const [custom, builtin] = await Promise.all([
			repo.listDecks(mode), repo.catalogDecks.where('track').equals(mode === 'lang' ? 'en' : 'js').sortBy('order'),
		]);
		const [allCards, catalogCards, allStates] = await Promise.all([repo.cards.toArray(), repo.catalogCards.toArray(), repo.reviewStates.toArray()]);
		return [...builtin, ...custom].map(deck => {
			const source = deck.source === 'builtin' ? 'builtin' as const : 'custom' as const;
			const cards = (source === 'builtin' ? catalogCards : allCards).filter(card => card.deckId === deck.id);
			const states = allStates.filter(state => state.deckId === deck.id);
			const valid = states.filter(state => {
				const card = cards.find(c => c.id === state.cardId);
				if (!card) return false;
				if (state.direction === 'forward') return true;
				try { createPresentation(card, 'reverse_reveal', mode); return true; } catch { return false; }
			});
			const started = new Set(valid.map(s => s.cardId)).size;
			return { id:deck.id, title:deck.title, source, mode, level:'level' in deck ? deck.level : undefined,
				count:cards.length, started, due:valid.filter(s => s.dueAt <= now).length };
		});
	});
}
export type LibraryDeck = Awaited<ReturnType<typeof listLibrary>>[number];
