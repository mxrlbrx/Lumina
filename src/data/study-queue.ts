import { createPresentation, type CardFormat } from './card-presentation.ts';
import { studyAttempt, createAttempt } from './review.ts';
import type { LearningMode } from '../store/uiStore';
import type { Card } from './decks.ts';
import type { CatalogCard } from './catalog.ts';
import type { ReviewState } from './scheduling.ts';

export const newTasksPerDay = 20;
export const formats = ['forward_reveal', 'forward_type', 'reverse_reveal', 'reverse_type'] as const;
export type StudyFormat = CardFormat | 'mixed';
export type StudyDeckData = {
	cards: (Card | CatalogCard)[];
	states: ReviewState[];
	mode: LearningMode;
	introduced: number;
};
export function studyDay(now: number) {
	const day = new Date(now);
	day.setHours(0, 0, 0, 0);
	const start = day.getTime();
	day.setDate(day.getDate() + 1);
	return { start, end: day.getTime() };
}

export function makeStudyAttempt(task: NonNullable<ReturnType<typeof planStudy>['task']>, mode: LearningMode) {
	return task.raw && 'front' in task.card
		? studyAttempt(task.card, mode, task.state)
		: createAttempt(task.card, mode, task.format, task.state);
}

export function planStudy(data: StudyDeckData, format: StudyFormat, now: number, lastCard?: string, early?: ReadonlySet<string>) {
	const states = new Map(data.states.map(state => [JSON.stringify([state.cardId, state.direction]), state]));
	const tasks: { card: Card | CatalogCard; state?: ReviewState; format: CardFormat; raw: boolean; priority: number; key: string }[] = [];
	let nextAt: number | undefined;
	let limited = false;
	for (const card of data.cards) {
		for (const direction of ['forward', 'reverse'] as const) {
			const key = JSON.stringify([card.id, direction]);
			const state = states.get(key);
			const preferred = state?.algorithm === 'fsrs-7' ? state.revision % 2 : 0;
			const candidates = format === 'mixed'
				? ([direction + (preferred ? '_type' : '_reveal'), direction + (preferred ? '_reveal' : '_type')] as CardFormat[])
				: formats.includes(format) && format.startsWith(direction) ? [format] : [];
			for (const candidate of candidates) {
				let raw = false;
				try { createPresentation(card, candidate, data.mode); }
				catch {
					if (candidate !== 'forward_reveal' || !('front' in card) || !card.front.trim() || !card.back.trim()) continue;
					raw = true;
				}
				if (state && state.dueAt > now) {
					nextAt = Math.min(nextAt ?? state.dueAt, state.dueAt);
					if (!early || early.has(key)) break;
				}
				if (!state && data.introduced >= newTasksPerDay) {
					limited = true;
					break;
				}
				const priority = state ? (state.dueAt <= now ? 0 : 2) : 1;
				tasks.push({ card, state, format: candidate, raw, priority, key });
				break;
			}
		}
	}
	tasks.sort((a,b) => a.priority - b.priority || (a.state?.dueAt ?? 0) - (b.state?.dueAt ?? 0));
	// Avoid repeating a card when another task of the same priority is available.
	const first = tasks[0];
	const task = first && (tasks.find(candidate => candidate.priority === first.priority && candidate.card.id !== lastCard) ?? first);
	return { task, nextAt, limited };
}
