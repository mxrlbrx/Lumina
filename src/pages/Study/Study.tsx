import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useLearning, type LearningMode } from '../../store/uiStore';
import { advanceCard, initialSession } from './session';
import './_study.scss';

const cards = {
	lang: [
		{ topic: 'French basics', prompt: 'Bonjour', hint: 'What does this mean in English?', answer: 'Hello' },
		{ topic: 'French basics', prompt: 'Merci', hint: 'What does this mean in English?', answer: 'Thank you' },
		{ topic: 'French basics', prompt: 'À bientôt', hint: 'What does this mean in English?', answer: 'See you soon' },
	],
	dev: [
		{ topic: 'JavaScript basics', prompt: 'Closure', hint: 'What does a closure retain access to?', answer: 'Its surrounding lexical scope, even after the outer function has returned.' },
		{ topic: 'JavaScript basics', prompt: 'const', hint: 'What does const prevent?', answer: 'Reassigning the binding. The value itself can still be mutable.' },
		{ topic: 'JavaScript basics', prompt: 'Promise', hint: 'What does a promise represent?', answer: 'The eventual result or failure of an asynchronous operation.' },
	],
};

function DemoSession({ mode }: { mode: LearningMode }) {
	const [session, setSession] = useState(initialSession);
	const [revealed, setRevealed] = useState(false);
	const deck = cards[mode];
	const complete = session.index >= deck.length;
	const card = deck[session.index];

	function answer(known: boolean) {
		setSession((current) => advanceCard(current, known, deck.length));
		setRevealed(false);
	}

	return (
		<main className="study">
			<header className="study__header">
				<div><p className="study__context">{mode === 'lang' ? 'Languages' : 'Development'} practice</p><h1>Study cards</h1></div>
				<Link to="/dashboard">Home</Link>
			</header>
			<p className="study__notice">Example cards · Progress in this practice session isn’t saved.</p>
			<div className="study__progress-label"><span>{complete ? 'Practice complete' : `Card ${session.index + 1} of ${deck.length}`}</span><span>{session.index} of {deck.length} reviewed</span></div>
			<progress className="study__progress" value={session.index} max={deck.length} aria-label="Cards reviewed" />
			{complete ? (
				<section className="study__card study__complete" aria-live="polite">
					<p className="study__topic">Practice complete</p>
					<h2>Nice work.</h2>
					<p>You knew {session.known} of {deck.length} example cards.</p>
					<button className="study__reveal" type="button" onClick={() => setSession(initialSession)}>Practice again</button>
				</section>
			) : (
				<>
					<section className="study__card" aria-label="Practice card">
						<p className="study__topic">{card.topic}</p>
						<h2>{card.prompt}</h2>
						<p className="study__hint">{card.hint}</p>
						<div className="study__answer" aria-live="polite">{revealed ? card.answer : 'Think of your answer, then reveal it.'}</div>
						{!revealed && <button className="study__reveal" type="button" onClick={() => setRevealed(true)}>Show answer</button>}
					</section>
					<div className="study__actions" aria-label="Rate your answer">
						<button type="button" disabled={!revealed} onClick={() => answer(false)}>Still learning</button>
						<button type="button" disabled={!revealed} onClick={() => answer(true)}>I knew it</button>
					</div>
				</>
			)}
		</main>
	);
}

export function Study() {
	const mode = useLearning((state) => state.mode);
	return <DemoSession key={mode} mode={mode} />;
}
