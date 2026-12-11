import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { deckRepository, type Deck, type Card, type CardProgress, type Review } from './decks';
import type { LearningMode } from '../store/uiStore';

type LoadState<T> = { data: T | null; error: boolean };
export function useDecks(mode: LearningMode): LoadState<Deck[]> {
	const [state, setState] = useState<LoadState<Deck[]>>({ data: null, error: false });
	useEffect(() => {
		const subscription = liveQuery(() => deckRepository.listDecks(mode)).subscribe({
			next: (data) => setState({ data, error: false }), error: () => setState({ data: null, error: true }),
		});
		return () => subscription.unsubscribe();
	}, [mode]);
	return state;
}
export function useDeck(id: string): LoadState<{ deck: Deck | undefined; cards: Card[]; progress: CardProgress[] }> {
	const [state, setState] = useState<LoadState<{ deck: Deck | undefined; cards: Card[]; progress: CardProgress[] }>>({ data: null, error: false });
	useEffect(() => {
		const subscription = liveQuery(async () => ({ deck: await deckRepository.decks.get(id), cards: await deckRepository.listCards(id), progress: await deckRepository.progress.where('deckId').equals(id).toArray() })).subscribe({
			next: (data) => setState({ data, error: false }), error: () => setState({ data: null, error: true }),
		});
		return () => subscription.unsubscribe();
	}, [id]);
	return state;
}
export function useProgress(mode: LearningMode): LoadState<{ cards: Card[]; progress: CardProgress[]; reviews: Review[] }> {
	const [state, setState] = useState<LoadState<{ cards: Card[]; progress: CardProgress[]; reviews: Review[] }>>({ data: null, error: false });
	useEffect(() => {
		const subscription = liveQuery(async () => {
			const decks = await deckRepository.listDecks(mode);
			const ids = decks.map((deck) => deck.id);
			if (!ids.length) return { cards: [], progress: [], reviews: [] };
			const [cards, progress, reviews] = await Promise.all([
				deckRepository.cards.where('deckId').anyOf(ids).toArray(),
				deckRepository.progress.where('deckId').anyOf(ids).toArray(),
				deckRepository.reviews.where('deckId').anyOf(ids).toArray(),
			]);
			return { cards, progress, reviews };
		}).subscribe({ next: (data) => setState({ data, error: false }), error: () => setState({ data: null, error: true }) });
		return () => subscription.unsubscribe();
	}, [mode]);
	return state;
}
