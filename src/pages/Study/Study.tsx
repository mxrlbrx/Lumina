import { useRef, useState, type TouchEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { AnimatedIcon } from '../../components/AnimatedIcon/AnimatedIcon';
import { Link, useSearchParams } from 'react-router-dom';
import { useDeck } from '../../data/useDecks';
import { deckRepository, type Card, type CardProgress } from '../../data/decks';
import { isDue } from '../../data/scheduling';
import { useLearning, type LearningMode } from '../../store/uiStore';
import { useText } from '../../store/i18n';
import { answerCard, createSession, revealCard, swipeAction } from './session';
import './_study.scss';

type StudyCard = { id?: string; prompt: string; hint: string; answer: string };
function DemoSession({ mode, deckCards, deckId }: { mode: LearningMode; deckCards?: StudyCard[]; deckId?: string }) {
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
	const [saving, setSaving] = useState(false);
	const [saveError, setSaveError] = useState(false);
	const processing = useRef(false);
	const recorded = useRef(new Set<string>());
	const touchStart = useRef<{ x: number; y: number } | null>(null);
	const lastSwipe = useRef(0);
	const remaining = new Set(session.queue).size;
	const complete = remaining === 0;
	const card = cards[session.queue[0]];

	async function answer(known: boolean) {
		if (processing.current) return;
		processing.current = true;
		setSaving(true); setSaveError(false);
		try {
			if (deckId && card.id && !recorded.current.has(card.id)) {
				await deckRepository.recordReview(deckId, card.id, known && !session.revealed);
				recorded.current.add(card.id);
			}
			setSession((current) => answerCard(current, known));
			setShowAnswer(false);
		} catch { setSaveError(true); }
		finally { processing.current = false; setSaving(false); }
	}
	async function flip() {
		if (processing.current || Date.now() - lastSwipe.current < 500) return;
		processing.current = true;
		setSaving(true); setSaveError(false);
		try {
			if (!showAnswer && deckId && card.id && !recorded.current.has(card.id)) {
				await deckRepository.recordReview(deckId, card.id, false);
				recorded.current.add(card.id);
			}
			if (!showAnswer) setSession((current) => revealCard(current));
			setShowAnswer((current) => !current);
		} catch { setSaveError(true); }
		finally { processing.current = false; setSaving(false); }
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
			void answer(action === 'known');
		}
	}

	return (
		<main className="study">
			<h1 className="study__sr-only">{t.studyCards}</h1>
			{complete ? (
				<section className="study__complete" aria-live="polite">
					<CheckCircle2 size={48} aria-hidden="true" /><span className="study__sr-only">{t.complete}</span>
					<button className="study__reveal" type="button" aria-label={t.practiceAgain} title={t.practiceAgain} onClick={() => { recorded.current.clear(); setSession(createSession(cards.length)); setShowAnswer(false); }}><AnimatedIcon name="repeat" /></button>
				</section>
			) : (
				<>
					<button type="button" className={`study__card${showAnswer ? ' is-flipped' : ''}`} onClick={() => void flip()} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} onTouchCancel={() => { touchStart.current = null; }} aria-label={`${t.cardLabel}: ${showAnswer ? card.answer : `${card.prompt}. ${card.hint}`}. ${showAnswer ? t.flipBack : t.frontHint}`} aria-pressed={showAnswer} disabled={saving}>
						<span className="study__card-inner">
							<span className="study__face study__face--front" aria-hidden={showAnswer}><strong>{card.prompt}</strong>{card.hint && <span className="study__hint">{card.hint}</span>}</span>
							<span className="study__face study__face--back" aria-hidden={!showAnswer}><strong lang={!deckCards && mode === 'lang' ? 'ru' : undefined}>{card.answer}</strong></span>
						</span>
					</button>
					<div className="study__actions" aria-label={t.cardLabel}>
						<button type="button" aria-label={t.learn} title={t.learn} disabled={saving} onClick={() => void answer(false)}><AnimatedIcon name="repeat" /></button>
						<button type="button" aria-label={t.know} title={t.know} disabled={saving} onClick={() => void answer(true)}><AnimatedIcon name="check" /></button>
					</div>
					{saveError && <p className="study__error" role="alert">{t.saveError}</p>}
				</>
			)}
		</main>
	);
}

function DeckReady({ id, mode, cards, progress, all }: { id: string; mode: LearningMode; cards: Card[]; progress: CardProgress[]; all: boolean }) {
	const t = useText();
	const [selected] = useState(() => {
		const byCard = new Map(progress.map((entry) => [entry.cardId, entry]));
		return cards.filter((card) => all || isDue(byCard.get(card.id), Date.now())).map((card) => ({ id: card.id, prompt: card.front, hint: '', answer: card.back }));
	});
	if (!selected.length) return <main className="study study--message"><p>{t.noDue}</p><Link to={`/study?deck=${encodeURIComponent(id)}&all=1`}>{t.reviewAll}</Link></main>;
	return <DemoSession mode={mode} deckId={id} deckCards={selected} />;
}
function DeckStudy({ id, mode, all }: { id: string; mode: LearningMode; all: boolean }) {
	const t = useText();
	const { data, error } = useDeck(id);
	if (error) return <main className="study study--message"><p role="alert">{t.storageError}</p><Link to="/dashboard">{t.returnHome}</Link></main>;
	if (!data) return <main className="study study--message"><p role="status">{t.loading}</p></main>;
	if (!data.deck || data.deck.mode !== mode) return <main className="study study--message"><p>{t.notFound}</p><Link to="/dashboard">{t.returnHome}</Link></main>;
	if (!data.cards.length) return <main className="study study--message"><p>{t.noStudyCards}</p><Link to={`/decks/${id}`}>{t.editDeckLink}</Link></main>;
	return <DeckReady key={`${id}:${all}`} id={id} mode={mode} cards={data.cards} progress={data.progress} all={all} />;
}

export function Study() {
	const mode = useLearning((state) => state.mode);
	const [params] = useSearchParams();
	const deckId = params.get('deck');
	const all = params.get('all') === '1';
	return deckId ? <DeckStudy key={`${mode}:${deckId}:${all}`} id={deckId} mode={mode} all={all} /> : <DemoSession key={mode} mode={mode} />;
}
