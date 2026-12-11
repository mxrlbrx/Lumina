import { useRef, useState, type TouchEvent } from 'react';
import { Link } from 'react-router-dom';
import { useLearning, type LearningMode } from '../../store/uiStore';
import { useText } from '../../store/i18n';
import { answerCard, createSession, revealCard, swipeAction } from './session';
import './_study.scss';

function DemoSession({ mode }: { mode: LearningMode }) {
	const t = useText();
	const cards = mode === 'lang' ? [
		{ topic: t.englishBasics, prompt: 'Hello', hint: t.frontHint, answer: 'Привет' },
		{ topic: t.englishBasics, prompt: 'Thank you', hint: t.frontHint, answer: 'Спасибо' },
		{ topic: t.englishBasics, prompt: 'See you soon', hint: t.frontHint, answer: 'До скорой встречи' },
	] : [
		{ topic: t.jsBasics, prompt: 'Closure', hint: t.jsClosureQuestion, answer: t.jsClosureAnswer },
		{ topic: t.jsBasics, prompt: 'const', hint: t.jsConstQuestion, answer: t.jsConstAnswer },
		{ topic: t.jsBasics, prompt: 'Promise', hint: t.jsPromiseQuestion, answer: t.jsPromiseAnswer },
	];
	const [session, setSession] = useState(() => createSession(cards.length));
	const [showAnswer, setShowAnswer] = useState(false);
	const touchStart = useRef<{ x: number; y: number } | null>(null);
	const lastSwipe = useRef(0);
	const remaining = new Set(session.queue).size;
	const complete = remaining === 0;
	const card = cards[session.queue[0]];

	function answer(known: boolean) {
		setSession((current) => answerCard(current, known));
		setShowAnswer(false);
	}
	function flip() {
		if (Date.now() - lastSwipe.current < 500) return;
		if (!showAnswer) setSession((current) => revealCard(current));
		setShowAnswer((current) => !current);
	}
	function onTouchStart(event: TouchEvent<HTMLButtonElement>) {
		if (event.touches.length !== 1) { touchStart.current = null; return; }
		touchStart.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
	}
	function onTouchEnd(event: TouchEvent<HTMLButtonElement>) {
		const start = touchStart.current;
		touchStart.current = null;
		if (!start || event.changedTouches.length !== 1) return;
		const dx = event.changedTouches[0].clientX - start.x;
		const dy = event.changedTouches[0].clientY - start.y;
		const action = swipeAction(dx, dy);
		if (action) {
			lastSwipe.current = Date.now();
			answer(action === 'known');
		}
	}

	return (
		<main className="study">
			<header className="study__header">
				<div><p className="study__context">{mode === 'lang' ? t.languages : t.development}</p><h1>{t.studyCards}</h1></div>
				<Link to="/dashboard">{t.home}</Link>
			</header>
			<p className="study__notice">{t.exampleNotice}</p>
			<div className="study__progress-label"><span>{complete ? t.complete : `${remaining} ${t.remaining}`}</span><span>{cards.length - remaining} / {cards.length}</span></div>
			<progress className="study__progress" value={cards.length - remaining} max={cards.length} aria-label={t.reviewed} />
			{complete ? (
				<section className="study__complete" aria-live="polite">
					<p className="study__topic">{t.complete}</p><h2>{t.goodWork}</h2>
					<button className="study__reveal" type="button" onClick={() => { setSession(createSession(cards.length)); setShowAnswer(false); }}>{t.practiceAgain}</button>
				</section>
			) : (
				<>
					<button type="button" className={`study__card${showAnswer ? ' is-flipped' : ''}`} onClick={flip} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} onTouchCancel={() => { touchStart.current = null; }} aria-label={`${t.cardLabel}: ${showAnswer ? card.answer : card.prompt}. ${showAnswer ? t.flipBack : t.frontHint}`} aria-pressed={showAnswer}>
						<span className="study__card-inner">
							<span className="study__face study__face--front" aria-hidden={showAnswer}><span className="study__topic">{card.topic}</span><strong>{card.prompt}</strong><span className="study__hint">{card.hint}</span></span>
							<span className="study__face study__face--back" aria-hidden={!showAnswer}><span className="study__topic">{card.topic}</span><strong lang={mode === 'lang' ? 'ru' : undefined}>{card.answer}</strong><span className="study__hint">{t.backHint}</span></span>
						</span>
					</button>
					<p className="study__gestures">{t.gestures}</p>
					<div className="study__actions" aria-label={t.cardLabel}>
						<button type="button" onClick={() => answer(false)}>{t.learn}</button>
						<button type="button" onClick={() => answer(true)}>{t.know}</button>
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
