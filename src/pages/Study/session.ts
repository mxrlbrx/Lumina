export type Session = { queue: number[]; revealed: boolean };
export const createSession = (total: number): Session => ({ queue: Array.from({ length: total }, (_, index) => index), revealed: false });
export function revealCard(session: Session): Session {
	if (session.queue.length === 0 || session.revealed) return session;
	return { queue: [...session.queue, session.queue[0]], revealed: true };
}
export function answerCard(session: Session, known: boolean): Session {
	if (session.queue.length === 0) return session;
	const [current, ...remaining] = session.queue;
	return { queue: !known && !session.revealed ? [...remaining, current] : remaining, revealed: false };
}
export function swipeAction(dx: number, dy: number): 'known' | 'learn' | null {
	if (Math.abs(dy) < 60 || Math.abs(dy) <= Math.abs(dx) * 1.3) return null;
	return dy < 0 ? 'known' : 'learn';
}
