import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { deckRepository, type Deck, type Card } from './decks';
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
export function useDeck(id: string): LoadState<{ deck: Deck | undefined; cards: Card[] }> {
	const [state, setState] = useState<LoadState<{ deck: Deck | undefined; cards: Card[] }>>({ data: null, error: false });
	useEffect(() => {
		const subscription = liveQuery(async () => ({ deck: await deckRepository.decks.get(id), cards: await deckRepository.listCards(id) })).subscribe({
			next: (data) => setState({ data, error: false }), error: () => setState({ data: null, error: true }),
		});
		return () => subscription.unsubscribe();
	}, [id]);
	return state;
}
