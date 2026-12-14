import { createPresentation, type CardFormat, type CardPresentation } from './card-presentation.ts';
import { type LegacySchedule, type Rating, type ReviewKey, type ReviewState, validLegacy, checkTime } from './scheduling.ts';
import { srsConfig } from './srs-config.ts';
import type { AnswerResult } from './answer-check.ts';
import type { Card } from './decks.ts';
import type { CatalogCard } from './catalog.ts';
import type { LearningMode } from '../store/uiStore';

type Result = {
	rating: Rating;
	reviewedAt: number;
	gradingResult?: Pick<AnswerResult, 'status' | 'reason'>;
	manuallyConfirmed?: boolean;
	responseTimeMs?: number;
};

export type Attempt = ReviewKey & {
	id: string;
	format: CardFormat;
	presentation: CardPresentation | { front: string; back: string; mode: LearningMode };
	expected: number | LegacySchedule;
};
export type Confirmation = Attempt & Result;
export type ReviewEvent = Omit<Attempt, 'expected' | 'presentation'> & Result & {
	kind: 'srs';
	algorithm: 'fsrs-7';
	configId: string;
	revision: number;
	legacyBefore?: LegacySchedule;
};

export function equalData(a: unknown, b: unknown): boolean {
	if (a === b) return true;
	if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
	const left = a as Record<string, unknown>, right = b as Record<string, unknown>;
	return Object.keys(left).length === Object.keys(right).length &&
		Object.keys(left).every(k => Object.hasOwn(right, k) && equalData(left[k], right[k]));
}

export function expectedVersion(state?: ReviewState) {
	if (!state) return 0;
	if (state.algorithm === 'fsrs-7') return state.revision;
	if (state.algorithm !== 'legacy-v1' || !validLegacy(state)) throw new Error('Unsupported schedule');
	const { reviewedAt, intervalDays, dueAt } = state;
	return { reviewedAt, intervalDays, dueAt };
}

export class ReviewConflict extends Error {}

// The current two-button screen shows the unmodified pair, including identical sides.
export function studyAttempt(card: Card, mode: LearningMode, state?: ReviewState): Attempt {
	return {
		id: crypto.randomUUID(), cardId: card.id, deckId: card.deckId, direction: 'forward', format: 'forward_reveal',
		presentation: { front: card.front, back: card.back, mode }, expected: expectedVersion(state),
	};
}

export function createAttempt(card: Card | CatalogCard, mode: LearningMode | undefined, format: CardFormat, state?: ReviewState): Attempt {
	const presentation = createPresentation(card, format, mode);
	const { cardId, deckId, direction } = presentation.question;
	if (state && (state.cardId !== cardId || state.deckId !== deckId || state.direction !== direction)) throw new Error('Mismatched state');
	return { id: crypto.randomUUID(), cardId, deckId, direction, format, presentation, expected: expectedVersion(state) };
}

export function validateEvent(e: ReviewEvent) {
	checkTime(e.reviewedAt);
	if (e.kind !== 'srs' || e.algorithm !== 'fsrs-7' || e.configId !== srsConfig.id ||
		typeof e.id !== 'string' || !e.id.trim() || e.id.length > 128 ||
		!['forward','reverse'].includes(e.direction) || ![e.direction + '_reveal', e.direction + '_type'].includes(e.format) ||
		!['again','hard','good','easy'].includes(e.rating) || !Number.isSafeInteger(e.revision) || e.revision < 1 ||
		(e.legacyBefore !== undefined && (e.revision !== 1 || !validLegacy(e.legacyBefore) || e.legacyBefore.reviewedAt > e.reviewedAt)) ||
		(e.manuallyConfirmed !== undefined && typeof e.manuallyConfirmed !== 'boolean') ||
		(e.responseTimeMs !== undefined && (!Number.isSafeInteger(e.responseTimeMs) || e.responseTimeMs < 0))) throw new Error('Invalid review event');
	const result = e.gradingResult;
	if (result !== undefined && (!result || !['correct','incorrect','empty','needs_review'].includes(result.status) ||
		(result.reason !== undefined && !['invalid_input','different_value'].includes(result.reason)))) throw new Error('Invalid grading result');
}

export function reviewEvent(input: Confirmation): ReviewEvent {
	const { id, cardId, deckId, direction, format, reviewedAt, rating, gradingResult, manuallyConfirmed, responseTimeMs, expected } = input;
	const event: ReviewEvent = {
		kind: 'srs', algorithm: 'fsrs-7', configId: srsConfig.id,
		id, cardId, deckId, direction, format, reviewedAt, rating,
		revision: typeof expected === 'number' ? expected + 1 : 1,
	};
	if (typeof expected !== 'number') event.legacyBefore = expected;
	if (gradingResult) {
		event.gradingResult = { status: gradingResult.status };
		if (gradingResult.reason !== undefined) event.gradingResult.reason = gradingResult.reason;
	}
	if (manuallyConfirmed !== undefined) event.manuallyConfirmed = manuallyConfirmed;
	if (responseTimeMs !== undefined) event.responseTimeMs = responseTimeMs;
	validateEvent(event);
	return event;
}
