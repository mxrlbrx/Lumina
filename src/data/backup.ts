import type { Card, CardProgress, Deck, DeckRepository, Review } from './decks.ts';

export type Backup = { format: 'lumina-backup'; version: 1; decks: Deck[]; cards: Card[]; progress: CardProgress[]; reviews: Review[] };
export const MAX_BACKUP_BYTES = 50 * 1024 * 1024;
const MAX_ENTRIES = 100000;
const validText = (value: unknown, max: number): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const validTime = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 8640000000000000;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const unique = (ids: string[]) => new Set(ids).size === ids.length;

export function validateBackup(input: unknown): Backup {
	if (!isRecord(input) || input.format !== 'lumina-backup' || input.version !== 1 || !Array.isArray(input.decks) || !Array.isArray(input.cards) || !Array.isArray(input.progress) || !Array.isArray(input.reviews)) throw new Error('Invalid backup');
	const { decks, cards, progress, reviews } = input;
	if ([decks, cards, progress, reviews].some((items) => items.length > MAX_ENTRIES)) throw new Error('Backup too large');
	if (!decks.every((d: unknown) => isRecord(d) && validText(d.id, 128) && (d.mode === 'lang' || d.mode === 'dev') && validText(d.title, 100) && validTime(d.createdAt))) throw new Error('Invalid decks');
	if (!cards.every((c: unknown) => isRecord(c) && validText(c.id, 128) && validText(c.deckId, 128) && validText(c.front, 2000) && validText(c.back, 2000) && validTime(c.createdAt))) throw new Error('Invalid cards');
	if (!progress.every((p: unknown) => isRecord(p) && validText(p.cardId, 128) && validText(p.deckId, 128) && validTime(p.reviewedAt) && validTime(p.dueAt) && typeof p.intervalDays === 'number' && Number.isFinite(p.intervalDays) && p.intervalDays >= 0 && p.intervalDays <= 90)) throw new Error('Invalid progress');
	if (!reviews.every((r: unknown) => isRecord(r) && validText(r.id, 128) && validText(r.cardId, 128) && validText(r.deckId, 128) && typeof r.known === 'boolean' && validTime(r.reviewedAt))) throw new Error('Invalid reviews');
	const backup = input as Backup;
	if (!unique(backup.decks.map((d) => d.id)) || !unique(backup.cards.map((c) => c.id)) || !unique(backup.progress.map((p) => p.cardId)) || !unique(backup.reviews.map((r) => r.id))) throw new Error('Duplicate identifiers');
	const deckIds = new Set(backup.decks.map((d) => d.id));
	const cardDecks = new Map(backup.cards.map((c) => [c.id, c.deckId]));
	if (backup.cards.some((c) => !deckIds.has(c.deckId)) || backup.progress.some((p) => cardDecks.get(p.cardId) !== p.deckId) || backup.reviews.some((r) => cardDecks.get(r.cardId) !== r.deckId)) throw new Error('Broken references');
	return backup;
}

export async function exportBackup(repo: DeckRepository): Promise<Backup> {
	const data = await repo.transaction('r', repo.decks, repo.cards, repo.progress, repo.reviews, async () => ({ format: 'lumina-backup' as const, version: 1 as const, decks: await repo.decks.toArray(), cards: await repo.cards.toArray(), progress: await repo.progress.toArray(), reviews: await repo.reviews.toArray() }));
	return validateBackup(data);
}
export async function importBackup(repo: DeckRepository, input: unknown): Promise<number> {
	const backup = validateBackup(input);
	const deckIds = new Map(backup.decks.map((d) => [d.id, crypto.randomUUID()]));
	const cardIds = new Map(backup.cards.map((c) => [c.id, crypto.randomUUID()]));
	await repo.transaction('rw', repo.decks, repo.cards, repo.progress, repo.reviews, async () => {
		await repo.decks.bulkAdd(backup.decks.map((d) => ({ id: deckIds.get(d.id)!, mode: d.mode, title: d.title, createdAt: d.createdAt })));
		await repo.cards.bulkAdd(backup.cards.map((c) => ({ id: cardIds.get(c.id)!, deckId: deckIds.get(c.deckId)!, front: c.front, back: c.back, createdAt: c.createdAt })));
		await repo.progress.bulkAdd(backup.progress.map((p) => ({ cardId: cardIds.get(p.cardId)!, deckId: deckIds.get(p.deckId)!, intervalDays: p.intervalDays, dueAt: p.dueAt, reviewedAt: p.reviewedAt })));
		await repo.reviews.bulkAdd(backup.reviews.map((r) => ({ id: crypto.randomUUID(), cardId: cardIds.get(r.cardId)!, deckId: deckIds.get(r.deckId)!, known: r.known, reviewedAt: r.reviewedAt })));
	});
	return backup.decks.length;
}
