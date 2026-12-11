import { useRef, useState, type TouchEvent } from 'react';
import { Check, CheckCircle2, RotateCcw } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { useDeck } from '../../data/useDecks';
import { useLearning, type LearningMode } from '../../store/uiStore';
import { useText } from '../../store/i18n';
import { answerCard, createSession, revealCard, swipeAction } from './session';
import './_study.scss';

type StudyCard = { prompt: string; hint: string; answer: string };
function DemoSession({ mode, deckCards }: { mode: LearningMode; deckCards?: StudyCard[] }) {
	const t = useText();
	const [snapshot] = useState(deckCards);
	const cards = snapshot ?? (mode === 'lang' ? [
		{ prompt: 'Hello', hint: '', answer: 'Привет' },
		{ prompt: 'Thank you', hint: '', answer: 'Спасибо' },
		{ prompt: 'See you soon', hint: '', answer: 'До скорой встречи' },
	] : [
		{ prompt: 'Closure', hint: t.jsClosureQuestion, answer: t.jsClosureAnswer },
		{ prompt: 'const', hint: t.jsConstQuestion, answer: t.jsConstAnswer },
		{ prompt: 'Promise', hint: t.jsPromiseQuestion, answer: t.jsPromiseAnswer },
	]);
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
			<h1 className="study__sr-only">{t.studyCards}</h1>
			{complete ? (
				<section className="study__complete" aria-live="polite">
					<CheckCircle2 size={48} aria-hidden="true" /><span className="study__sr-only">{t.complete}</span>
					<button className="study__reveal" type="button" aria-label={t.practiceAgain} title={t.practiceAgain} onClick={() => { setSession(createSession(cards.length)); setShowAnswer(false); }}><RotateCcw aria-hidden="true" /></button>
				</section>
			) : (
				<>
					<button type="button" className={`study__card${showAnswer ? ' is-flipped' : ''}`} onClick={flip} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} onTouchCancel={() => { touchStart.current = null; }} aria-label={`${t.cardLabel}: ${showAnswer ? card.answer : `${card.prompt}. ${card.hint}`}. ${showAnswer ? t.flipBack : t.frontHint}`} aria-pressed={showAnswer}>
						<span className="study__card-inner">
							<span className="study__face study__face--front" aria-hidden={showAnswer}><strong>{card.prompt}</strong>{card.hint && <span className="study__hint">{card.hint}</span>}</span>
							<span className="study__face study__face--back" aria-hidden={!showAnswer}><strong lang={!deckCards && mode === 'lang' ? 'ru' : undefined}>{card.answer}</strong></span>
						</span>
					</button>
					<div className="study__actions" aria-label={t.cardLabel}>
						<button type="button" aria-label={t.learn} title={t.learn} onClick={() => answer(false)}><RotateCcw aria-hidden="true" /></button>
						<button type="button" aria-label={t.know} title={t.know} onClick={() => answer(true)}><Check aria-hidden="true" /></button>
					</div>
				</>
			)}
		</main>
	);
}

function DeckStudy({ id, mode }: { id: string; mode: LearningMode }) {
	const t = useText();
	const { data, error } = useDeck(id);
	if (error) return <main className="study study--message"><p role="alert">{t.storageError}</p><Link to="/dashboard">{t.returnHome}</Link></main>;
	if (!data) return <main className="study study--message"><p role="status">{t.loading}</p></main>;
	if (!data.deck || data.deck.mode !== mode) return <main className="study study--message"><p>{t.notFound}</p><Link to="/dashboard">{t.returnHome}</Link></main>;
	if (!data.cards.length) return <main className="study study--message"><p>{t.noStudyCards}</p><Link to={`/decks/${id}`}>{t.editDeckLink}</Link></main>;
	return <DemoSession key={id} mode={mode} deckCards={data.cards.map((card) => ({ prompt: card.front, hint: '', answer: card.back }))} />;
}

export function Study() {
	const mode = useLearning((state) => state.mode);
	const [params] = useSearchParams();
	const deckId = params.get('deck');
	return deckId ? <DeckStudy key={`${mode}:${deckId}`} id={deckId} mode={mode} /> : <DemoSession key={mode} mode={mode} />;
}
