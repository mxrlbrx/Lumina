import { DefaultScheduler, Rating, State } from 'ts-fsrs';
import { FSRS7_DEFAULT_WEIGHTS } from 'ts-fsrs/models/fsrs-7';
import { checkTime, initial, validLegacy, validTime, type Memory, type Rating as Grade, type Task } from './scheduling.ts';
import { srsConfig } from './srs-config.ts';

export const profile = { ...srsConfig, weights: [...FSRS7_DEFAULT_WEIGHTS] };
const grades = { again: Rating.Again, hard: Rating.Hard, good: Rating.Good, easy: Rating.Easy } as const;
const phases = { learning: State.Learning, review: State.Review, relearning: State.Relearning };
const inRange = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max;

export function restore(input: unknown): Memory {
	const m = input as Memory;
	if (!m || m.algorithm !== 'fsrs-7' || m.stateVersion !== 1 || m.configId !== profile.id ||
		!Object.hasOwn(phases, m.phase) || !validTime(m.dueAt) || !validTime(m.lastReviewedAt) ||
		m.dueAt <= m.lastReviewedAt || !Number.isSafeInteger(m.revision) || m.revision < 1 ||
		m.reps !== m.revision || !Number.isSafeInteger(m.lapses) || m.lapses < 0 || m.lapses >= m.reps ||
		!inRange(m.stability, 0.0001, 36500) || !inRange(m.stabilityFast, 0.0001, 36500) ||
		!inRange(m.difficulty, 1, 10) || !Number.isSafeInteger(m.learningStep) || m.learningStep < 0 ||
		m.learningStep >= (m.phase === 'learning' ? profile.learningSteps.length : m.phase === 'relearning' ? profile.relearningSteps.length : 1) ||
		!inRange(m.scheduledDays, 0, profile.maximumInterval) ||
		(m.phase === 'review') !== (m.scheduledDays >= profile.graduatingInterval) ||
		(m.phase === 'relearning' && !m.lapses) || (m.phase === 'learning' && m.lapses > 0) ||
		Math.abs(m.dueAt - m.lastReviewedAt - m.scheduledDays * 86400000) > 1) throw new Error('Invalid FSRS state');
	initial(m, m.lastReviewedAt);
	return { ...m };
}

export function serialize(state: Memory) {
	return restore(state);
}

async function createEngine() {
	const scheduler = await DefaultScheduler(profile);
	type Card = ReturnType<typeof scheduler.newCard>;

	function cardFor(task: Task, now: number): Card {
		initial(task, now);
		const cardId = JSON.stringify([task.cardId, task.direction]);
		if (task.algorithm === 'new') return scheduler.newCard({ cardId, now: new Date(now) });
		if (task.algorithm === 'legacy-v1') {
			if (!validLegacy(task) || now < task.reviewedAt) throw new Error('Clock moved backwards');
			return scheduler.newCard({ cardId, now: new Date(now) });
		}
		const m = restore(task);
		if (now < m.lastReviewedAt) throw new Error('Clock moved backwards');
		return {
			cardId, state: phases[m.phase], scheduleStatus: m.phase === 'review' ? 'review' : 'learning',
			dueAt: new Date(m.dueAt), lastReviewAt: new Date(m.lastReviewedAt),
			stability: m.stability, stabilityFast: m.stabilityFast, difficulty: m.difficulty,
			reps: m.reps, lapses: m.lapses, learningStep: m.learningStep, scheduledDays: m.scheduledDays,
		};
	}

	function apply(task: Task, rating: Grade, now: number): Memory {
		if (!Object.hasOwn(grades, rating)) throw new Error('Invalid rating');
		const { card } = scheduler.review({ card: cardFor(task, now), now: new Date(now), grade: grades[rating] });
		const { cardId, deckId, direction } = task;
		return restore({
			cardId, deckId, direction, algorithm: 'fsrs-7', stateVersion: 1, configId: profile.id,
			revision: task.algorithm === 'fsrs-7' ? task.revision + 1 : 1,
			dueAt: card.dueAt.getTime(), lastReviewedAt: card.lastReviewAt?.getTime(),
			phase: card.state === State.Review ? 'review' : card.state === State.Relearning ? 'relearning' : 'learning',
			stability: card.stability, stabilityFast: card.stabilityFast, difficulty: card.difficulty,
			learningStep: card.learningStep, scheduledDays: card.scheduledDays, reps: card.reps, lapses: card.lapses,
		});
	}

	function preview(task: Task, now: number) {
		const results = scheduler.preview({ card: cardFor(task, now), now: new Date(now) });
		const options = {} as Record<Grade, { dueAt: number; intervalMs: number }>;
		for (const { grade, card } of results) {
			const name = (Object.keys(grades) as Grade[]).find(key => grades[key] === grade)!;
			const dueAt = card.dueAt.getTime();
			checkTime(dueAt);
			options[name] = { dueAt, intervalMs: dueAt - now };
		}
		return options;
	}

	function recall(task: Task, now: number) {
		if (task.algorithm !== 'fsrs-7') return null;
		const card = cardFor(task, now);
		const elapsed = scheduler.chrono.difference(card.lastReviewAt!, new Date(now));
		return scheduler.model.forgettingCurve(card, elapsed);
	}
	return { apply, preview, recall };
}

let engine: ReturnType<typeof createEngine> | undefined;
export function getEngine() {
	engine ??= createEngine().catch(error => { engine = undefined; throw error; });
	return engine;
}
