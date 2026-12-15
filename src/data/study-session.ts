import { checkAnswer, type AnswerResult } from './answer-check.ts';
import type { Attempt, Confirmation } from './review.ts';
import type { Rating, Task } from './scheduling.ts';

export const ratings: Rating[] = ['again', 'hard', 'good', 'easy'];

export async function prepareStudyAnswer(attempt: Attempt, task: Task, now: number, input?: string) {
	const { presentation } = attempt;
	const result = input !== undefined && 'solution' in presentation ? checkAnswer(presentation.solution, input) : undefined;
	const { getEngine } = await import('./fsrs-adapter.ts');
	const preview = (await getEngine()).preview(task, now);
	return { result, preview };
}

export function confirmStudyAnswer(attempt: Attempt, rating: Rating, reviewedAt: number, result?: AnswerResult): Confirmation {
	const gradingResult = result && { status: result.status, reason: result.reason };
	return { ...attempt, rating, reviewedAt, gradingResult, manuallyConfirmed: true };
}
