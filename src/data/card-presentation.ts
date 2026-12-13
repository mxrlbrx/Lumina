import { isCatalogSide, type CatalogCard, type CatalogSide, type Track } from './catalog.ts';
import type { Card, CardDirection } from './decks.ts';
import type { LearningMode } from '../store/uiStore';

export type CardInteraction = 'reveal' | 'type';
export type CardFormat = `${CardDirection}_${CardInteraction}`;
export type CardSolution = Pick<CatalogSide, 'answer' | 'answerType' | 'acceptedAnswers' | 'grading' | 'context' | 'resultType' | 'expectedValue'> & {
  kind: string;
  example?: string;
  explanation?: string;
};
export type CardQuestion = {
  cardId: string;
  deckId: string;
  track: Track;
  kind: string;
  format: CardFormat;
  direction: CardDirection;
  interaction: CardInteraction;
  prompt: string;
  promptFormat: 'text' | 'code';
  instruction: string;
  answerType: string;
};
export type CardPresentation = { question: CardQuestion; solution: CardSolution; issues: ('prompt_contains_answer' | 'instruction_contains_answer')[] };
const formats: CardFormat[] = ['forward_reveal', 'forward_type', 'reverse_reveal', 'reverse_type'];
const nonempty = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

function hideAnswers(text: string, answers: string[]): { text: string; changed: boolean } {
  const marker = '\uE000';
  if (text.includes(marker)) throw new Error('Question contains a reserved marker');
  let result = text;
  for (const answer of [...answers].sort((a, b) => b.length - a.length)) {
    if (!answer.trim()) continue;
    const sourceFor = (value: string) => {
      const escaped = value.trim().split(/\s+/u).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
      return /[\p{L}\p{N}_]/u.test(value) ? `(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])` : escaped;
    };
    result = result.replace(new RegExp(sourceFor(answer), 'giu'), marker);
    if (new RegExp(sourceFor(answer.normalize('NFKC')), 'iu').test(result.normalize('NFKC'))) {
      throw new Error('Question contains an answer in a normalized form');
    }
  }
  return { text: result.replaceAll(marker, '[…]'), changed: result !== text };
}

export function createPresentation(card: Card | CatalogCard, format: CardFormat, customMode?: LearningMode): CardPresentation {
  if (!card || !nonempty(card.id) || !nonempty(card.deckId) || !formats.includes(format)) throw new Error('Invalid card or format');
  const [direction, interaction] = format.split('_') as [CardDirection, CardInteraction];
  let content: Pick<CatalogCard, 'kind' | 'forward' | 'reverse' | 'example' | 'explanation'> | undefined;
  let track: Track;
  if ('forward' in card) {
    if (card.track !== 'en' && card.track !== 'js') throw new Error('Invalid track');
    track = card.track;
    content = card;
  } else {
    if (customMode !== 'lang' && customMode !== 'dev') throw new Error('Custom card requires learning mode');
    track = customMode === 'lang' ? 'en' : 'js';
    if (!nonempty(card.front) || !nonempty(card.back)) throw new Error('Invalid custom card');
    if (card.content && !card.contentNeedsReview && card.front === card.content.forward?.prompt && card.back === card.content.forward?.answer) content = card.content;
    if (!content && direction === 'reverse') throw new Error('Reverse side is unavailable for this custom card');
  }
  const custom = !('forward' in card) ? card : undefined;
  const side: CatalogSide = content ? content[direction] : {
    prompt: custom!.front, promptFormat: 'text', instruction: '', answer: custom!.back,
    answerType: 'custom_text', acceptedAnswers: [custom!.back], grading: 'self_review',
  };
  if (!side || !nonempty(side.prompt) || !nonempty(side.answer) || !Array.isArray(side.acceptedAnswers) || !side.acceptedAnswers.every(nonempty) || !nonempty(side.answerType) || !nonempty(side.grading) || !['text', 'code'].includes(side.promptFormat) || typeof side.instruction !== 'string') throw new Error('Invalid card side');
  if (content && !isCatalogSide(side)) throw new Error('Invalid structured card side');
  const answers = [...side.acceptedAnswers];
  if (!answers.includes(side.answer)) answers.push(side.answer);
  const prompt = side.promptFormat === 'text' ? hideAnswers(side.prompt, answers) : { text: side.prompt, changed: false };
  if (prompt.changed && !/[\p{L}\p{N}]/u.test(prompt.text)) throw new Error('Question is unusable after hiding the answer');
  const instruction = hideAnswers(side.instruction, answers);
  const issues: CardPresentation['issues'] = [];
  if (prompt.changed) issues.push('prompt_contains_answer');
  if (instruction.changed) issues.push('instruction_contains_answer');
  const solution: CardSolution = {
    kind: content?.kind ?? 'custom', answer: side.answer, answerType: side.answerType,
    acceptedAnswers: answers, grading: side.grading,
    ...(side.context !== undefined ? { context: side.context } : {}),
    ...(side.resultType !== undefined ? { resultType: side.resultType } : {}),
    ...('expectedValue' in side ? { expectedValue: structuredClone(side.expectedValue) } : {}),
    ...(content?.example !== undefined ? { example: content.example } : {}),
    ...(content?.explanation !== undefined ? { explanation: content.explanation } : {}),
  };
  return { question: { cardId: card.id, deckId: card.deckId, track, kind: solution.kind, format, direction, interaction, prompt: prompt.text, promptFormat: side.promptFormat, instruction: instruction.text, answerType: side.answerType }, solution, issues };
}
