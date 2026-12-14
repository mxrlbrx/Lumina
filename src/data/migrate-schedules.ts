import type { Transaction } from 'dexie';
import type { CardProgress, Review } from './decks.ts';
import { validLegacy, validTime, type CardDirection, type LegacyState } from './scheduling.ts';
import { equalData } from './review.ts';

type OldState = CardProgress & { direction: CardDirection; algorithm?: string };
const key = (entry: OldState) => JSON.stringify([entry.cardId, entry.direction]);

export async function migrateSchedules(tx: Transaction) {
	const deckIds = new Set<string>();
	const owners = new Map<string,string>();
	for (const [decks, cards] of [['decks','cards'], ['catalogDecks','catalogCards']]) {
		const ids = new Set<string>(await tx.table(decks).toCollection().primaryKeys());
		for (const id of ids) {
			if (deckIds.has(id)) throw new Error('Deck conflict: ' + id);
			deckIds.add(id);
		}
		for (const card of await tx.table(cards).toArray()) {
			if (!ids.has(card.deckId) || owners.has(card.id)) throw new Error('Card conflict: ' + card.id);
			owners.set(card.id, card.deckId);
		}
	}

	const states = new Map<string, LegacyState>();
	function insert(s: OldState) {
		if (!validLegacy(s) || owners.get(s.cardId) !== s.deckId || !owners.has(s.cardId) ||
			!['forward','reverse'].includes(s.direction) || (s.algorithm !== undefined && s.algorithm !== 'legacy-v1')) {
			throw new Error('Invalid legacy state: ' + key(s));
		}
		const next: LegacyState = { ...s, algorithm: 'legacy-v1' };
		const previous = states.get(key(s));
		if (previous && !equalData(previous, next)) throw new Error('Schedule conflict: ' + key(s));
		states.set(key(s), next);
	}
	// Validate outside cursor callbacks so a conflict rejects the upgrade itself.
	for (const state of await tx.table<OldState>('reviewStates').toArray()) insert(state);
	for (const p of await tx.table<CardProgress>('progress').toArray()) insert({ ...p, direction:'forward' });
	const scheduled = new Set([...states.values()].map(s => s.cardId));
	let missing = 0;
	const history = await tx.table<Review>('reviews').toArray();
	for (const event of history) {
		if (!owners.has(event.cardId) || owners.get(event.cardId) !== event.deckId ||
			!('known' in event) || typeof event.known !== 'boolean' || !validTime(event.reviewedAt)) throw new Error('Invalid legacy event: ' + event.id);
		if (!scheduled.has(event.cardId)) missing++;
	}
	if (missing) console.warn('Legacy reviews without a schedule:', missing);
	await tx.table('reviewStatesV4').bulkAdd([...states.values()]);
	await tx.table('reviewEvents').bulkAdd(history);
}
