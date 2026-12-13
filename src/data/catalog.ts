import type { DeckRepository } from './decks.ts';

export type Track = 'en' | 'js';
export type CatalogSide = { prompt: string; promptFormat: 'text' | 'code'; instruction: string; answer: string; answerType: string; acceptedAnswers: string[]; grading: string; context?: string; resultType?: string; expectedValue?: unknown };
export type CatalogDeck = { id: string; track: Track; title: string; level: string; order: number; cardCount: number; source: 'builtin'; catalogId: string };
export type CatalogCard = { id: string; deckId: string; track: Track; order: number; level: string; kind: string; contentKey: string; forward: CatalogSide; reverse: CatalogSide; example?: string; explanation?: string; source: 'builtin'; catalogId: string };
type Catalog = { schemaVersion: 1; catalogId: string; baseLanguage: 'ru'; deckCount: number; cardCount: number; tracks: { id: Track; title: string; targetLanguage: string; cardCount: number }[]; presentationModes: { id: string; direction: string; interaction: string }[]; decks: Omit<CatalogDeck, 'source' | 'catalogId'>[]; cards: Omit<CatalogCard, 'source' | 'catalogId'>[] };
const record = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string' && v.trim().length > 0;
const integer = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;
const unique = (values: string[]) => new Set(values).size === values.length;
const member = (v: unknown, values: readonly string[]) => typeof v === 'string' && values.includes(v);
export function isJsonValue(value: unknown, seen = new Set<object>()): boolean {
 if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
 if (typeof value === 'number') return Number.isFinite(value);
 if (typeof value !== 'object' || seen.has(value)) return false;
 if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) return false;
 seen.add(value);
 const valid = Object.values(value).every(item => isJsonValue(item, seen));
 seen.delete(value);
 return valid;
}
export function isSupportedGrading(answerType: string, grading: string): boolean {
 const byType: Record<string, string> = { english_text:'text_with_review', russian_text:'text_with_review', sentence:'text_with_review', javascript_term:'code_exact_with_review', javascript_code:'code_exact_with_review', russian_explanation:'self_review', javascript_value:'typed_value', custom_text:'self_review' };
 return byType[answerType] === grading;
}
export const isCatalogSide = (v: unknown) => {
 if (!record(v) || !text(v.prompt) || !text(v.instruction) || !text(v.answer) || !member(v.promptFormat, ['text','code']) || !member(v.answerType, ['english_text','russian_text','sentence','javascript_term','javascript_code','russian_explanation','javascript_value']) || !member(v.grading, ['text_with_review','code_exact_with_review','self_review','typed_value']) || !Array.isArray(v.acceptedAnswers) || !v.acceptedAnswers.every(text) || !v.acceptedAnswers.includes(v.answer)) return false;
 if (!isSupportedGrading(v.answerType as string, v.grading as string)) return false;
 if (v.context !== undefined && typeof v.context !== 'string') return false;
 if (v.grading === 'typed_value') {
  if (v.answerType !== 'javascript_value' || !member(v.resultType, ['number','string','boolean','array','object','null','undefined'])) return false;
  if (v.resultType === 'undefined') return !('expectedValue' in v);
  if (!('expectedValue' in v) || !isJsonValue(v.expectedValue)) return false;
  const value = v.expectedValue;
  if (v.resultType === 'null') return value === null;
  if (v.resultType === 'array') return Array.isArray(value);
  if (v.resultType === 'object') return record(value);
  return typeof value === v.resultType && (typeof value !== 'number' || Number.isFinite(value));
 }
 return true;
};
export function validateCatalog(input: unknown): Catalog {
 if (!record(input) || input.schemaVersion !== 1 || !text(input.catalogId) || input.baseLanguage !== 'ru' || !integer(input.deckCount) || !integer(input.cardCount) || !Array.isArray(input.decks) || !Array.isArray(input.cards) || !Array.isArray(input.tracks) || !Array.isArray(input.presentationModes) || input.deckCount !== input.decks.length || input.cardCount !== input.cards.length) throw new Error('Invalid catalog metadata');
 const c = input as unknown as Catalog;
 if (!c.tracks.every(t => record(t) && member(t.id,['en','js']) && text(t.title) && t.targetLanguage === (t.id === 'en' ? 'en' : 'javascript') && integer(t.cardCount)) || !unique(c.tracks.map(t=>t.id))) throw new Error('Invalid tracks');
 const modes = ['forward_reveal','forward_type','reverse_reveal','reverse_type'];
 if (c.presentationModes.length !== 4 || !c.presentationModes.every(m => record(m) && member(m.id,modes) && m.id === `${m.direction}_${m.interaction}`) || !unique(c.presentationModes.map(m=>m.id))) throw new Error('Invalid modes');
 if (!c.decks.every(d=>record(d) && text(d.id) && member(d.track,['en','js']) && c.tracks.some(t=>t.id===d.track) && text(d.title) && text(d.level) && integer(d.order) && integer(d.cardCount)) || !unique(c.decks.map(d=>d.id))) throw new Error('Invalid decks');
 if (!c.cards.every(card=>record(card) && text(card.id) && text(card.deckId) && member(card.track,['en','js']) && integer(card.order) && text(card.level) && member(card.kind,['vocabulary','sentence','concept','code_prediction']) && text(card.contentKey) && isCatalogSide(card.forward) && isCatalogSide(card.reverse) && (card.example === undefined || typeof card.example === 'string') && (card.explanation === undefined || typeof card.explanation === 'string') && c.decks.some(d=>d.id===card.deckId && d.track===card.track)) || !unique(c.cards.map(x=>x.id)) || !unique(c.cards.map(x=>x.contentKey))) throw new Error('Invalid cards');
 if (!unique(c.decks.map(d=>JSON.stringify([d.track,d.order]))) || !unique(c.cards.map(card=>JSON.stringify([card.deckId,card.order])))) throw new Error('Duplicate order');
 if (c.decks.some(d=>c.cards.filter(card=>card.deckId===d.id).length !== d.cardCount) || c.tracks.some(t=>c.cards.filter(card=>card.track===t.id).length !== t.cardCount)) throw new Error('Invalid counts');
 return c;
}
export async function importCatalog(repo: DeckRepository, input: unknown): Promise<void> {
 const catalog = validateCatalog(input);
 await repo.transaction('rw', repo.decks, repo.cards, repo.catalogDecks, repo.catalogCards, async () => {
  const [storedDecks, storedCards] = await Promise.all([repo.catalogDecks.toArray(), repo.catalogCards.toArray()]);
  const deckIds = new Set(catalog.decks.map(deck=>deck.id)), cardIds = new Set(catalog.cards.map(card=>card.id));
  if (storedDecks.some(deck=>deck.catalogId===catalog.catalogId && !deckIds.has(deck.id)) || storedCards.some(card=>card.catalogId===catalog.catalogId && !cardIds.has(card.id))) throw new Error('Catalog removal requires a migration');
  for (const deck of catalog.decks) {
   const existing = await repo.catalogDecks.get(deck.id);
   if (await repo.decks.get(deck.id) || (existing && existing.catalogId !== catalog.catalogId)) throw new Error('Deck ID conflict');
  }
  for (const card of catalog.cards) {
   const existing = await repo.catalogCards.get(card.id);
   const key = await repo.catalogCards.where('contentKey').equals(card.contentKey).first();
   if (await repo.cards.get(card.id) || (existing && (existing.catalogId !== catalog.catalogId || existing.contentKey !== card.contentKey || existing.deckId !== card.deckId)) || (key && key.id !== card.id)) throw new Error('Card conflict');
  }
  await repo.catalogDecks.bulkPut(catalog.decks.map(deck=>({...deck, source:'builtin' as const, catalogId:catalog.catalogId})));
  await repo.catalogCards.bulkPut(catalog.cards.map(card=>({...card, source:'builtin' as const, catalogId:catalog.catalogId})));
 });
}
