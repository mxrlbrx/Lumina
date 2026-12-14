export type Schedule = { intervalDays: number; dueAt: number };
// Kept for legacy callers and regression tests only. No repository write uses this rule.
const DAY = 24 * 60 * 60 * 1000;
export function scheduleReview(previous: Schedule | undefined, known: boolean, now: number): Schedule {
	if (!known) return { intervalDays: 0, dueAt: now + 10 * 60 * 1000 };
	const last = previous?.intervalDays ?? 0;
	const intervalDays = last < 1 ? 1 : last < 3 ? 3 : last < 7 ? 7 : Math.min(last * 2, 90);
	return { intervalDays, dueAt: now + intervalDays * DAY };
}
export type CardDirection = 'forward' | 'reverse';
export type ReviewKey = { cardId: string; deckId: string; direction: CardDirection };
export type Rating = 'again' | 'hard' | 'good' | 'easy';
export type LegacySchedule = Schedule & { reviewedAt: number };
export type LegacyState = ReviewKey & LegacySchedule & { algorithm: 'legacy-v1' };
export type Memory = ReviewKey & {
	algorithm: 'fsrs-7';
	stateVersion: 1;
	configId: string;
	revision: number;
	dueAt: number;
	lastReviewedAt: number;
	stability: number;
	stabilityFast: number;
	difficulty: number;
	phase: 'learning' | 'relearning' | 'review';
	learningStep: number;
	reps: number;
	lapses: number;
	scheduledDays: number;
};
export type ReviewState = LegacyState | Memory;
export type Task = ReviewState | (ReviewKey & { algorithm: 'new' });

export function validTime(value: unknown): value is number {
	return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= 8640000000000000;
}
export function validLegacy(input: unknown): input is LegacySchedule {
	const s = input as LegacySchedule;
	return !!s && validTime(s.reviewedAt) && validTime(s.dueAt) && Number.isFinite(s.intervalDays) && s.intervalDays >= 0 && s.intervalDays <= 90;
}
export function checkTime(now: number) {
	if (!validTime(now) || !now) throw new Error('Invalid review time');
}
export function initial({ cardId, deckId, direction }: ReviewKey, now: number): Task {
	checkTime(now);
	if (!cardId?.trim() || !deckId?.trim() || (direction !== 'forward' && direction !== 'reverse')) throw new Error('Invalid review key');
	return { cardId, deckId, direction, algorithm: 'new' };
}
export function dueAt(task: Task | undefined) {
	return !task || task.algorithm === 'new' ? null : task.dueAt;
}
export function classify(task: Task | undefined, now: number) {
	checkTime(now);
	const due = dueAt(task);
	return due === null ? 'new' : due <= now ? 'due' : 'scheduled';
}
export function isDue(progress: Pick<Schedule, 'dueAt'> | undefined, now: number) {
	return !progress || progress.dueAt <= now;
}
