export type Schedule = { intervalDays: number; dueAt: number };
const DAY = 24 * 60 * 60 * 1000;
export function scheduleReview(previous: Schedule | undefined, known: boolean, now: number): Schedule {
	if (!known) return { intervalDays: 0, dueAt: now + 10 * 60 * 1000 };
	const last = previous?.intervalDays ?? 0;
	const intervalDays = last < 1 ? 1 : last < 3 ? 3 : last < 7 ? 7 : Math.min(last * 2, 90);
	return { intervalDays, dueAt: now + intervalDays * DAY };
}
export function isDue(progress: Schedule | undefined, now: number) { return !progress || progress.dueAt <= now; }
