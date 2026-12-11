export type Session = { index: number; known: number };
export const initialSession: Session = { index: 0, known: 0 };
export function advanceCard(session: Session, known: boolean, total: number): Session {
	if (session.index >= total) return session;
	return { index: session.index + 1, known: session.known + (known ? 1 : 0) };
}
