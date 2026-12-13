import type { Card, CardProgress, Deck, DeckRepository, Review, ReviewState } from './decks.ts';
import { validateCatalog, type CatalogCard, type CatalogDeck } from './catalog.ts';

type LegacyBackup = { format: 'lumina-backup'; version: 1; decks: Deck[]; cards: Card[]; progress: CardProgress[]; reviews: Review[] };
export type Backup = Omit<LegacyBackup, 'version'> & { version: 2; catalogDecks: CatalogDeck[]; catalogCards: CatalogCard[]; reviewStates: ReviewState[] };
export const MAX_BACKUP_BYTES = 50 * 1024 * 1024;
const MAX_ENTRIES = 100000;
const validText = (value: unknown, max: number): value is string => typeof value === 'string' && value.trim().length > 0 && value.length <= max;
const validTime = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 8640000000000000;
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
const unique = (ids: string[]) => new Set(ids).size === ids.length;
const validSchedule = (p: unknown) => isRecord(p) && validText(p.cardId, 128) && validText(p.deckId, 128) && validTime(p.reviewedAt) && validTime(p.dueAt) && typeof p.intervalDays === 'number' && Number.isFinite(p.intervalDays) && p.intervalDays >= 0 && p.intervalDays <= 90;

export function validateBackup(input: unknown): Backup {
 if (!isRecord(input) || input.format !== 'lumina-backup' || (input.version !== 1 && input.version !== 2) || !Array.isArray(input.decks) || !Array.isArray(input.cards) || !Array.isArray(input.progress) || !Array.isArray(input.reviews)) throw new Error('Invalid backup');
 const { decks, cards, progress, reviews } = input;
 const catalogDecks = input.version === 2 ? input.catalogDecks : [];
 const catalogCards = input.version === 2 ? input.catalogCards : [];
 const states = input.version === 2 ? input.reviewStates : progress.map((p: Record<string, unknown>) => ({ ...p, direction:'forward' }));
 if (!Array.isArray(catalogDecks) || !Array.isArray(catalogCards) || !Array.isArray(states) || [decks,cards,progress,reviews,catalogDecks,catalogCards,states].some(a=>a.length>MAX_ENTRIES)) throw new Error('Invalid backup size');
 if (!decks.every((d: unknown) => isRecord(d) && validText(d.id,128) && (d.mode==='lang'||d.mode==='dev') && validText(d.title,100) && validTime(d.createdAt))) throw new Error('Invalid decks');
 if (!cards.every((c: unknown) => isRecord(c) && validText(c.id,128) && validText(c.deckId,128) && validText(c.front,2000) && validText(c.back,2000) && validTime(c.createdAt))) throw new Error('Invalid cards');
 if (!progress.every(validSchedule) || !states.every((p: unknown) => validSchedule(p) && isRecord(p) && (p.direction==='forward'||p.direction==='reverse'))) throw new Error('Invalid progress');
 if (!reviews.every((r: unknown) => isRecord(r) && validText(r.id,128) && validText(r.cardId,128) && validText(r.deckId,128) && typeof r.known==='boolean' && validTime(r.reviewedAt))) throw new Error('Invalid reviews');
 if (!catalogDecks.every((d: unknown) => isRecord(d) && d.source==='builtin' && validText(d.catalogId,128)) || !catalogCards.every((c: unknown) => isRecord(c) && c.source==='builtin' && validText(c.catalogId,128))) throw new Error('Invalid catalog');
 const typedDecks = catalogDecks as CatalogDeck[], typedCards = catalogCards as CatalogCard[];
 for (const id of new Set(typedDecks.map(d=>d.catalogId))) {
  const ds = typedDecks.filter(d=>d.catalogId===id), cs = typedCards.filter(c=>c.catalogId===id);
  const tracks = [...new Set(ds.map(d=>d.track))].map(track=>({id:track,title:track,targetLanguage:track==='en'?'en':'javascript',cardCount:cs.filter(c=>c.track===track).length}));
  validateCatalog({schemaVersion:1,catalogId:id,baseLanguage:'ru',deckCount:ds.length,cardCount:cs.length,tracks,presentationModes:['forward_reveal','forward_type','reverse_reveal','reverse_type'].map(value=>{const [direction,interaction]=value.split('_');return {id:value,direction,interaction};}),decks:ds,cards:cs});
 }
 if (typedCards.some(c=>!typedDecks.some(d=>d.id===c.deckId && d.catalogId===c.catalogId))) throw new Error('Broken catalog references');
 if (!unique([...decks,...typedDecks].map(d=>d.id)) || !unique([...cards,...typedCards].map(c=>c.id)) || !unique(progress.map(p=>p.cardId)) || !unique(states.map(p=>JSON.stringify([p.cardId,p.direction]))) || !unique(reviews.map(r=>r.id))) throw new Error('Duplicate identifiers');
 if (input.version === 2 && (progress.some(p=>!states.some(s=>s.cardId===p.cardId && s.direction==='forward' && s.deckId===p.deckId && s.intervalDays===p.intervalDays && s.dueAt===p.dueAt && s.reviewedAt===p.reviewedAt)) || states.some(s=>s.direction==='forward' && !progress.some(p=>p.cardId===s.cardId && p.deckId===s.deckId && p.intervalDays===s.intervalDays && p.dueAt===s.dueAt && p.reviewedAt===s.reviewedAt)))) throw new Error('Conflicting progress');
 const deckIds = new Set(decks.map(d=>d.id));
 const cardDecks = new Map([...cards,...typedCards].map(c=>[c.id,c.deckId]));
 if (cards.some(c=>!deckIds.has(c.deckId)) || [...progress,...states,...reviews].some(p=>cardDecks.get(p.cardId)!==p.deckId)) throw new Error('Broken references');
 return {format:'lumina-backup',version:2,decks,cards,progress,reviews,catalogDecks:typedDecks,catalogCards:typedCards,reviewStates:states};
}

export async function exportBackup(repo: DeckRepository): Promise<Backup> {
 const data = await repo.transaction('r', [repo.decks, repo.cards, repo.progress, repo.reviews, repo.reviewStates, repo.catalogDecks, repo.catalogCards], async () => ({ format:'lumina-backup' as const,version:2 as const,decks:await repo.decks.toArray(),cards:await repo.cards.toArray(),progress:await repo.progress.toArray(),reviews:await repo.reviews.toArray(),reviewStates:await repo.reviewStates.toArray(),catalogDecks:await repo.catalogDecks.toArray(),catalogCards:await repo.catalogCards.toArray() }));
 return validateBackup(data);
}
export async function importBackup(repo: DeckRepository, input: unknown): Promise<number> {
 const backup = validateBackup(input);
 const deckIds = new Map(backup.decks.map(d=>[d.id,crypto.randomUUID()]));
 const cardIds = new Map(backup.cards.map(c=>[c.id,crypto.randomUUID()]));
 const builtinIds = new Set(backup.catalogCards.map(c=>c.id));
 await repo.transaction('rw', [repo.decks, repo.cards, repo.progress, repo.reviews, repo.reviewStates, repo.catalogDecks, repo.catalogCards], async () => {
  for (const d of backup.catalogDecks) {
   const existing = await repo.catalogDecks.get(d.id);
   if (await repo.decks.get(d.id) || (existing && (existing.catalogId!==d.catalogId || existing.track!==d.track))) throw new Error('Deck conflict');
   if (!existing) await repo.catalogDecks.add(d);
  }
  for (const c of backup.catalogCards) {
   const existing = await repo.catalogCards.get(c.id);
   const key = await repo.catalogCards.where('contentKey').equals(c.contentKey).first();
   if (await repo.cards.get(c.id) || (existing && (existing.catalogId!==c.catalogId || existing.contentKey!==c.contentKey || existing.deckId!==c.deckId || existing.track!==c.track)) || (key && key.id!==c.id)) throw new Error('Card conflict');
   if (!existing) await repo.catalogCards.add(c);
  }
  await repo.decks.bulkAdd(backup.decks.map(d=>({...d,source:'custom' as const,id:deckIds.get(d.id)!})));
  await repo.cards.bulkAdd(backup.cards.map(c=>({...c,source:'custom' as const,id:cardIds.get(c.id)!,deckId:deckIds.get(c.deckId)!})));
  for (const state of backup.reviewStates) {
   const builtin = builtinIds.has(state.cardId);
   const next = builtin ? state : {...state,cardId:cardIds.get(state.cardId)!,deckId:deckIds.get(state.deckId)!};
   const existing = await repo.reviewStates.get([next.cardId,next.direction]);
   if (builtin && existing && (existing.deckId!==next.deckId || existing.intervalDays!==next.intervalDays || existing.dueAt!==next.dueAt || existing.reviewedAt!==next.reviewedAt)) throw new Error('Progress conflict');
   if (!existing) {
    await repo.reviewStates.add(next);
    if (next.direction==='forward' && !(await repo.progress.get(next.cardId))) { await repo.progress.add({cardId:next.cardId,deckId:next.deckId,intervalDays:next.intervalDays,dueAt:next.dueAt,reviewedAt:next.reviewedAt}); }
   }
  }
  const customReviews: Review[] = [];
  for (const review of backup.reviews) {
   const builtin = builtinIds.has(review.cardId);
   if (builtin) {
    const existing = await repo.reviews.get(review.id);
    if (existing && JSON.stringify(existing)!==JSON.stringify(review)) throw new Error('Review conflict');
    if (!existing) await repo.reviews.add(review);
   } else customReviews.push({...review,id:crypto.randomUUID(),cardId:cardIds.get(review.cardId)!,deckId:deckIds.get(review.deckId)!});
  }
  await repo.reviews.bulkAdd(customReviews);
 });
 return backup.decks.length + backup.catalogDecks.length;
}
