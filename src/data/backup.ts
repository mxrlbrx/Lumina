import type { DeckRepository, Deck, Card, Review, ReviewState } from './decks.ts';
import { validateCatalog, type CatalogCard, type CatalogDeck } from './catalog.ts';
import { profile, restore } from './fsrs-adapter.ts';
import { validLegacy, validTime, type LegacyState } from './scheduling.ts';
import { equalData, validateEvent, type ReviewEvent } from './review.ts';

export type Backup = {
  format: 'lumina-backup';
  version: 3;
  decks: Deck[];
  cards: Card[];
  reviews: Review[];
  catalogDecks: CatalogDeck[];
  catalogCards: CatalogCard[];
  reviewStates: ReviewState[];
  srsConfigs: (typeof profile)[];
};
export const MAX_BACKUP_BYTES = 50 * 1024 * 1024;
const MAX_ENTRIES = 100000;
const validText = (value: unknown, max: number) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const unique = (ids: string[]) => new Set(ids).size === ids.length;
const stateKey = (s: { cardId: string; direction: string }) => JSON.stringify([s.cardId, s.direction]);

function readLegacy(row: unknown, direction: unknown): LegacyState {
  if (!isRecord(row) || !validText(row.cardId,128) || !validText(row.deckId,128)) throw new Error('Invalid identifiers');
  const { cardId, deckId } = row;
  if ((row.algorithm !== undefined && row.algorithm !== 'legacy-v1') ||
      (direction !== 'forward' && direction !== 'reverse') || !validLegacy(row)) throw new Error('Invalid progress');
  const { intervalDays, reviewedAt, dueAt } = row;
  return { cardId: String(cardId), deckId: String(deckId), algorithm:'legacy-v1', direction, intervalDays, reviewedAt, dueAt };
}

function readSchedules(version: number, rows: unknown[], progress: unknown[]): ReviewState[] {
  const legacy = progress.map(row => readLegacy(row, 'forward'));
  if (!unique(legacy.map(s => s.cardId))) throw new Error('Duplicate progress');
  if (version === 1) return legacy;
  const states = rows.map(row => {
    if (!isRecord(row)) throw new Error('Invalid schedule');
    if (version === 3 && row.algorithm === 'fsrs-7') return restore(row);
    if (version === 3 && row.algorithm !== 'legacy-v1') throw new Error('Unsupported schedule');
    return readLegacy(row, row.direction);
  });
  if (version === 2) {
    const direct = new Map(states.filter(s => s.direction === 'forward').map(s => [s.cardId,s]));
    if (legacy.length !== direct.size || legacy.some(s => !equalData(s,direct.get(s.cardId)))) throw new Error('Conflicting progress');
  }
  return states;
}

function checkHistory(states: ReviewState[], reviews: Review[], version: number) {
  const timelines = new Map<string, ReviewEvent[]>();
  const scheduled = new Set(states.map(s => s.cardId));
  let missing = 0;
  for (const event of reviews) {
    if (!event || !validText(event.id,128) || !validTime(event.reviewedAt)) throw new Error('Invalid review');
    if ('known' in event) {
      if ('kind' in event || typeof event.known !== 'boolean') throw new Error('Invalid legacy event');
      if (!scheduled.has(event.cardId)) missing++;
      continue;
    }
    if (version !== 3) throw new Error('Expected legacy review');
    validateEvent(event);
    const key = stateKey(event);
    const timeline = timelines.get(key) ?? [];
    timeline.push(event);
    timelines.set(key, timeline);
  }
  if (missing) console.warn('Legacy reviews without a schedule:', missing);
  for (const state of states) {
    if (state.algorithm !== 'fsrs-7') continue;
    const key = stateKey(state);
    const events = timelines.get(key)?.sort((a,b) => a.revision - b.revision);
    if (!events || events.length !== state.revision || events.at(-1)?.reviewedAt !== state.lastReviewedAt ||
        events.some((e,i) => e.revision !== i + 1 || (i > 0 && events[i-1].reviewedAt > e.reviewedAt))) throw new Error('Incomplete review history');
    timelines.delete(key);
  }
  if (timelines.size) throw new Error('Missing schedule');
}

export function validateBackup(input: unknown): Backup {
  if (!isRecord(input) || input.format !== 'lumina-backup' ||
      (input.version !== 1 && input.version !== 2 && input.version !== 3)) throw new Error('Invalid backup');
  const { version, decks, cards, reviews } = input;
  const progress = version === 3 ? [] : input.progress;
  const rows = version === 1 ? [] : input.reviewStates;
  const catalogDecks = version === 1 ? [] : input.catalogDecks;
  const catalogCards = version === 1 ? [] : input.catalogCards;
  if (!Array.isArray(decks) || !Array.isArray(cards) || !Array.isArray(reviews) || !Array.isArray(progress) ||
      !Array.isArray(catalogDecks) || !Array.isArray(catalogCards) || !Array.isArray(rows) ||
      [decks,cards,reviews,progress,catalogDecks,catalogCards,rows].some(a => a.length > MAX_ENTRIES)) throw new Error('Invalid backup size');
  if (version === 3 && ('progress' in input || !equalData(input.srsConfigs,[profile]))) throw new Error('Unsupported SRS configuration');
  const states = readSchedules(version,rows,progress);
  checkHistory(states,reviews,version);
 if (!decks.every((d: unknown) => isRecord(d) && validText(d.id,128) && (d.mode==='lang'||d.mode==='dev') && validText(d.title,100) && validTime(d.createdAt))) throw new Error('Invalid decks');
 if (!cards.every((c: unknown) => isRecord(c) && validText(c.id,128) && validText(c.deckId,128) && validText(c.front,2000) && validText(c.back,2000) && validTime(c.createdAt))) throw new Error('Invalid cards');
 if (!catalogDecks.every((d: unknown) => isRecord(d) && d.source==='builtin' && validText(d.catalogId,128)) || !catalogCards.every((c: unknown) => isRecord(c) && c.source==='builtin' && validText(c.catalogId,128))) throw new Error('Invalid catalog');
 const typedDecks = catalogDecks as CatalogDeck[], typedCards = catalogCards as CatalogCard[];
 for (const id of new Set(typedDecks.map(d=>d.catalogId))) {
  const ds = typedDecks.filter(d=>d.catalogId===id), cs = typedCards.filter(c=>c.catalogId===id);
  const tracks = [...new Set(ds.map(d=>d.track))].map(track=>({id:track,title:track,targetLanguage:track==='en'?'en':'javascript',cardCount:cs.filter(c=>c.track===track).length}));
  validateCatalog({schemaVersion:1,catalogId:id,baseLanguage:'ru',deckCount:ds.length,cardCount:cs.length,tracks,presentationModes:['forward_reveal','forward_type','reverse_reveal','reverse_type'].map(value=>{const [direction,interaction]=value.split('_');return {id:value,direction,interaction};}),decks:ds,cards:cs});
 }
 if (typedCards.some(c=>!typedDecks.some(d=>d.id===c.deckId && d.catalogId===c.catalogId))) throw new Error('Broken catalog references');
 if (!unique([...decks,...typedDecks].map(d=>d.id)) || !unique([...cards,...typedCards].map(c=>c.id)) ||
     !unique(states.map(stateKey)) || !unique(reviews.map(r=>r.id))) throw new Error('Duplicate identifiers');
 const deckIds = new Set(decks.map(d=>d.id));
 const cardDecks = new Map([...cards,...typedCards].map(c=>[c.id,c.deckId]));
 if (cards.some(c=>!deckIds.has(c.deckId)) || [...states,...reviews].some(p=>!cardDecks.has(p.cardId) || cardDecks.get(p.cardId)!==p.deckId)) throw new Error('Broken references');
 return {format:'lumina-backup',version:3,decks,cards,reviews,catalogDecks:typedDecks,catalogCards:typedCards,reviewStates:states,srsConfigs:[structuredClone(profile)]};
}

export async function exportBackup(repo: DeckRepository): Promise<Backup> {
 const data = await repo.transaction('r', [repo.decks, repo.cards, repo.reviews, repo.reviewStates, repo.catalogDecks, repo.catalogCards], async () => ({
   format:'lumina-backup', version:3, decks:await repo.decks.toArray(), cards:await repo.cards.toArray(),
   reviews:await repo.reviews.toArray(), reviewStates:await repo.reviewStates.toArray(),
   catalogDecks:await repo.catalogDecks.toArray(), catalogCards:await repo.catalogCards.toArray(), srsConfigs:[profile],
 }));
 return validateBackup(data);
}
export async function importBackup(repo: DeckRepository, input: unknown): Promise<number> {
 const backup = validateBackup(structuredClone(input));
 const deckIds = new Map(backup.decks.map(d=>[d.id,crypto.randomUUID()]));
 const cardIds = new Map(backup.cards.map(c=>[c.id,crypto.randomUUID()]));
 const builtinIds = new Set(backup.catalogCards.map(c=>c.id));
 await repo.transaction('rw', [repo.decks, repo.cards, repo.reviews, repo.reviewStates, repo.catalogDecks, repo.catalogCards], async () => {
  for (const d of backup.catalogDecks) {
   const existing = await repo.catalogDecks.get(d.id);
   if (await repo.decks.get(d.id) || (existing && !equalData(existing,d))) throw new Error('Deck conflict');
   if (!existing) await repo.catalogDecks.add(d);
  }
  for (const c of backup.catalogCards) {
   const existing = await repo.catalogCards.get(c.id);
   const key = await repo.catalogCards.where('contentKey').equals(c.contentKey).first();
   if (await repo.cards.get(c.id) || (existing && !equalData(existing,c)) || (key && key.id!==c.id)) throw new Error('Card conflict');
   if (!existing) await repo.catalogCards.add(c);
  }
  await repo.decks.bulkAdd(backup.decks.map(d=>({...d,source:'custom' as const,id:deckIds.get(d.id)!})));
  await repo.cards.bulkAdd(backup.cards.map(c=>({...c,source:'custom' as const,id:cardIds.get(c.id)!,deckId:deckIds.get(c.deckId)!})));
  const existingDirections = new Set<string>();
  for (const state of backup.reviewStates) {
   const builtin = builtinIds.has(state.cardId);
   const next = builtin ? state : {...state,cardId:cardIds.get(state.cardId)!,deckId:deckIds.get(state.deckId)!};
   const existing = await repo.reviewStates.get([next.cardId,next.direction]);
   if (existing && !equalData(existing,next)) throw new Error('Progress conflict');
   if (!existing) await repo.reviewStates.add(next);
   else existingDirections.add(stateKey(next));
  }
  const binaryOwners = new Set((await repo.reviews.where('cardId').anyOf([...builtinIds]).toArray())
    .filter(r => 'known' in r).map(r => r.cardId));
  const customReviews: Review[] = [];
  for (const review of backup.reviews) {
   const builtin = builtinIds.has(review.cardId);
   if (builtin) {
    const existing = await repo.reviews.get(review.id);
    if (existing && !equalData(existing,review)) throw new Error('Review conflict');
    if (!existing) {
     if ('kind' in review ? existingDirections.has(stateKey(review)) : binaryOwners.has(review.cardId)) throw new Error('Review history conflict');
     await repo.reviews.add(review);
    }
   } else customReviews.push({...review,id:crypto.randomUUID(),cardId:cardIds.get(review.cardId)!,deckId:deckIds.get(review.deckId)!});
  }
  await repo.reviews.bulkAdd(customReviews);
 });
 return backup.decks.length + backup.catalogDecks.length;
}
