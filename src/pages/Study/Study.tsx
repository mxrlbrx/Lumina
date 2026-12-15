import { useRef, useState, type TouchEvent } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { AnimatedIcon } from '../../components/AnimatedIcon/AnimatedIcon';
import { useSearchParams } from 'react-router-dom';
import { SavedStudy } from './SavedStudy';
import { formats, type StudyFormat } from '../../data/study-queue';
import { useLearning, type LearningMode } from '../../store/uiStore';
import { useText } from '../../store/i18n';
import { answerCard, createSession, revealCard, swipeAction } from './session';
import './_study.scss';

function DemoSession({ mode }: { mode: LearningMode }) {
	const t = useText();
	const cards = (mode === 'lang' ? [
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
		setSession(current => answerCard(current, known));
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
			void answer(action === 'known');
		}
	}

	return (
		<main className="study">
			<h1 className="study__sr-only">{t.studyCards}</h1>
			{complete ? (
				<section className="study__complete" aria-live="polite">
					<CheckCircle2 size={48} aria-hidden="true" /><span className="study__sr-only">{t.complete}</span>
					<button className="study__reveal" type="button" aria-label={t.practiceAgain} title={t.practiceAgain} onClick={() => { setSession(createSession(cards.length)); setShowAnswer(false); }}><AnimatedIcon name="repeat" /></button>
				</section>
			) : (
				<>
					<button type="button" className={`study__card${showAnswer ? ' is-flipped' : ''}`} onClick={() => void flip()} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd} onTouchCancel={() => { touchStart.current = null; }} aria-label={`${t.cardLabel}: ${showAnswer ? card.answer : `${card.prompt}. ${card.hint}`}. ${showAnswer ? t.flipBack : t.frontHint}`} aria-pressed={showAnswer}>
						<span className="study__card-inner">
							<span className="study__face study__face--front" aria-hidden={showAnswer}><strong>{card.prompt}</strong>{card.hint && <span className="study__hint">{card.hint}</span>}</span>
							<span className="study__face study__face--back" aria-hidden={!showAnswer}><strong lang={mode === 'lang' ? 'ru' : undefined}>{card.answer}</strong></span>
						</span>
					</button>
					<div className="study__actions" aria-label={t.cardLabel}>
						<button type="button" aria-label={t.learn} title={t.learn} onClick={() => void answer(false)}><AnimatedIcon name="repeat" /></button>
						<button type="button" aria-label={t.know} title={t.know} onClick={() => void answer(true)}><AnimatedIcon name="check" /></button>
					</div>
				</>
			)}
		</main>
	);
}

export function Study() {
	const mode = useLearning(state => state.mode);
	const t = useText();
	const [params, setParams] = useSearchParams();
	const deckId = params.get('deck');
	const requested = params.get('format');
	const format: StudyFormat = formats.find(value => value === requested) ?? 'mixed';
	const ahead = params.get('all') === '1';
	if (!deckId) return <DemoSession key={mode} mode={mode} />;
	const labels = [t.forwardReveal, t.forwardType, t.reverseReveal, t.reverseType];
	return <div className="study-session">
		<label className="study__format">
			{t.studyFormat}
			<select value={format} onChange={event => {
				const next = new URLSearchParams(params);
				next.set('format', event.target.value);
				next.delete('all');
				setParams(next, { replace:true });
			}}>
				<option value="mixed">{t.studyMixed}</option>
				{formats.map((value, i) => <option key={value} value={value}>{labels[i]}</option>)}
			</select>
		</label>
		<SavedStudy key={JSON.stringify([deckId, mode, format, ahead])} id={deckId} mode={mode} format={format} ahead={ahead} />
	</div>;
}
