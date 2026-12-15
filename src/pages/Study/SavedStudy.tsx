import { useEffect, useRef, useState, type TouchEvent } from 'react';
import { Link } from 'react-router-dom';
import { deckRepository, StudyLimitReached } from '../../data/decks';
import { ReviewConflict, type Confirmation } from '../../data/review';
import { makeStudyAttempt, planStudy, studyDay, type StudyFormat } from '../../data/study-queue';
import type { Rating, Task } from '../../data/scheduling';
import type { AnswerResult } from '../../data/answer-check';
import { confirmStudyAnswer, prepareStudyAnswer, ratings } from '../../data/study-session';
import type { LearningMode } from '../../store/uiStore';
import { useLearning } from '../../store/uiStore';
import { useText } from '../../store/i18n';
import { swipeAction } from './session';

type Plan = ReturnType<typeof planStudy>;
type Active = { kind: 'active'; task: NonNullable<Plan['task']>; attempt: ReturnType<typeof makeStudyAttempt>; memory: Task };
type Screen = Active | { kind: 'loading' | 'missing' | 'error' | 'empty' } | { kind: 'done'; nextAt?: number; limited: boolean };

export function SavedStudy({ id, mode, format, ahead }: { id: string; mode: LearningMode; format: StudyFormat; ahead: boolean }) {
	const t = useText();
	const [screen, setScreen] = useState<Screen>({ kind: 'loading' });
	const [cycle, setCycle] = useState(0);
	const [totals, setTotals] = useState<Record<Rating, number>>({ again:0, hard:0, good:0, easy:0 });
	const last = useRef<string>(undefined);
	const completed = useRef(new Set<string>());
	const refresh = () => { setScreen({ kind:'loading' }); setCycle(n => n + 1); };

	useEffect(() => {
		let active = true;
		let timer: ReturnType<typeof setTimeout>;
		async function load() {
			try {
				const now = Date.now();
				const data = await deckRepository.studyDeck(id, mode, now);
				if (!active) return;
				if (!data) { setScreen({ kind:'missing' }); return; }
				if (!data.cards.length) { setScreen({ kind:'empty' }); return; }
				const plan = planStudy(data, format, now, last.current, ahead ? completed.current : undefined);
				if (plan.task) {
					const attempt = makeStudyAttempt(plan.task, mode);
					const { cardId, deckId, direction } = attempt;
					setScreen({ kind:'active', task:plan.task, attempt, memory:plan.task.state ?? { cardId, deckId, direction, algorithm:'new' } });
				} else {
					setScreen({ kind:'done', nextAt:plan.nextAt, limited:plan.limited });
					const next = Math.min(plan.nextAt ?? Infinity, plan.limited ? studyDay(now).end : Infinity);
					if (Number.isFinite(next)) timer = setTimeout(() => void load(), Math.max(0, Math.min(next - Date.now(), 2147483647)));
				}
			} catch { if (active) setScreen({ kind:'error' }); }
		}
		void load();
		return () => { active = false; clearTimeout(timer); };
	}, [id, mode, format, ahead, cycle]);

	if (screen.kind === 'active') return <StudyAttempt key={screen.attempt.id} active={screen} onRefresh={refresh} onSaved={rating => {
		last.current = screen.attempt.cardId;
		completed.current.add(screen.task.key);
		setTotals(old => ({ ...old, [rating]:old[rating] + 1 }));
		refresh();
	}} />;

	const total = Object.values(totals).reduce((sum, count) => sum + count, 0);
	const href = '/study?deck=' + encodeURIComponent(id) + '&format=' + format;
	return <main className="study study--message">
		{screen.kind === 'done' ? <>
			<p role="status">{total ? t.complete : screen.limited ? t.dayLimit : t.noDue}</p>
			{total > 0 && <>
				<p>{t.reviewsDone} · {total}</p>
				<p>{ratings.map(rating => ratingLabels(t)[rating] + ' ' + totals[rating]).join(' · ')}</p>
			</>}
			{screen.limited && total > 0 && <p>{t.dayLimit}</p>}
			{screen.nextAt && <p>{t.nextDue} · {new Date(screen.nextAt).toLocaleString()}</p>}
			<button type="button" onClick={refresh}>{t.refreshStudy}</button>
			{!ahead && screen.nextAt && <Link to={href + '&all=1'}>{t.reviewAll}</Link>}
		</> : screen.kind === 'empty' ? <>
			<p>{t.noStudyCards}</p>
			<Link to={'/decks/' + encodeURIComponent(id)}>{t.editDeckLink}</Link>
		</> : <p role={screen.kind === 'loading' ? 'status' : 'alert'}>{
			screen.kind === 'loading' ? t.loading : screen.kind === 'missing' ? t.notFound : t.storageError
		}</p>}
		{screen.kind !== 'loading' && <Link to="/dashboard">{t.returnHome}</Link>}
	</main>;
}

function ratingLabels(t: ReturnType<typeof useText>) {
	return { again:t.gradeAgain, hard:t.gradeHard, good:t.gradeGood, easy:t.gradeEasy };
}

function StudyAttempt({ active, onSaved, onRefresh }: { active: Active; onSaved: (rating: Rating) => void; onRefresh: () => void }) {
	const t = useText();
	const language = useLearning(s => s.language);
	const { attempt, memory } = active;
	const content = attempt.presentation;
	const prompt = 'front' in content ? content.front : content.question.prompt;
	const answer = 'front' in content ? content.back : content.solution.answer;
	const typing = attempt.format.endsWith('_type');
	const [input, setInput] = useState('');
	const [revealed, setRevealed] = useState(false);
	const [flipped, setFlipped] = useState(false);
	const [result, setResult] = useState<AnswerResult>();
	const [preview, setPreview] = useState<Record<Rating, { intervalMs: number }>>();
	const [pending, setPending] = useState<Confirmation>();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<'write' | 'conflict' | 'limit'>();
	const lock = useRef(false);
	const touchStart = useRef<{ id: number; x: number; y: number; scrollY: number } | null>(null);
	const lastSwipe = useRef(0);
	const swipeCard = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		const button = swipeCard.current;
		if (!button) return;
		const face = flipped ? '.study__face--back' : '.study__face--front';
		const content = button.querySelector<HTMLElement>(face + ' .study__face-content');
		if (!content) return;
		const update = () => {
			button.style.touchAction = content.scrollHeight > content.clientHeight + 1 ? 'pan-y' : 'pan-x';
		};
		const observer = new ResizeObserver(update);
		observer.observe(content);
		update();
		return () => observer.disconnect();
	}, [flipped]);

	async function show(check: boolean) {
		if (lock.current || (check && !input.trim())) return;
		lock.current = true;
		setBusy(true);
		setError(undefined);
		try {
			const prepared = await prepareStudyAnswer(attempt, memory, Date.now(), check ? input : undefined);
			setPreview(prepared.preview);
			setResult(prepared.result);
			setRevealed(true);
			setFlipped(true);
		} catch { setError('write'); }
		finally { lock.current = false; setBusy(false); }
	}
	async function confirm(rating: Rating, now: number) {
		if (lock.current || (pending && pending.rating !== rating)) return;
		lock.current = true;
		setBusy(true);
		setError(undefined);
		const command = pending ?? confirmStudyAnswer(attempt, rating, now, result);
		setPending(command);
		try {
			await deckRepository.confirmReview(command);
			onSaved(rating);
		} catch (reason) {
			setError(reason instanceof StudyLimitReached ? 'limit' : reason instanceof ReviewConflict ? 'conflict' : 'write');
			lock.current = false;
			setBusy(false);
		}
	}

	const blocked = error === 'conflict' || error === 'limit';
	const labels = ratingLabels(t);

	function toggle() {
		if (lock.current || pending || Date.now() - lastSwipe.current < 500) return;
		if (revealed) setFlipped(value => !value);
		else void show(false);
	}

	function onTouchStart(event: TouchEvent<HTMLButtonElement>) {
		touchStart.current = null;
		if (event.touches.length !== 1 || lock.current || pending || blocked) return;
		const face = event.currentTarget.querySelector(flipped ? '.study__face--back' : '.study__face--front');
		const content = face?.querySelector('.study__face-content');
		if (content && content.scrollHeight > content.clientHeight + 1) return;
		const touch = event.touches[0];
		touchStart.current = { id:touch.identifier, x:touch.clientX, y:touch.clientY, scrollY:window.scrollY };
	}

	function onTouchEnd(event: TouchEvent<HTMLButtonElement>) {
		const start = touchStart.current;
		touchStart.current = null;
		if (!start || event.touches.length || event.changedTouches.length !== 1) return;
		const touch = event.changedTouches[0];
		if (touch.identifier !== start.id || Math.abs(window.scrollY - start.scrollY) > 2) return;
		const action = swipeAction(touch.clientX - start.x, touch.clientY - start.y);
		if (!action) return;
		lastSwipe.current = Date.now();
		void confirm(action === 'known' ? 'good' : 'again', Date.now());
	}
	function interval(ms: number) {
		const unit = ms >= 86400000 ? 'day' : ms >= 3600000 ? 'hour' : 'minute';
		const divisor = unit === 'day' ? 86400000 : unit === 'hour' ? 3600000 : 60000;
		return new Intl.NumberFormat(language, { style:'unit', unit, maximumFractionDigits:1 }).format(ms / divisor);
	}

	const question = <>
		{'question' in content && content.question.instruction && <span className="study__hint">{content.question.instruction}</span>}
		{'question' in content && content.question.promptFormat === 'code' ? <code>{prompt}</code> : <strong>{prompt}</strong>}
	</>;
	const solution = <>
		{result && <span role={flipped ? 'status' : undefined}>{result.status === 'correct' ? t.studyCorrect : result.status === 'incorrect' ? t.studyIncorrect : t.studySelfCheck}</span>}
		{typing && input.trim() && <span>{t.studyAnswer} · {input}</span>}
		<code>{answer}</code>
	</>;
	const cardClass = 'study__card' + (flipped ? ' is-flipped' : '');

	return <main className="study study--saved">
		<h1 className="study__sr-only">{t.studyCards}</h1>
		{typing ? <div className={cardClass}><div className="study__card-inner">
			<div className="study__face study__face--front" inert={flipped}>
				<div className="study__face-content">
					{question}
					<form onSubmit={event => { event.preventDefault(); void show(true); }}>
						<textarea aria-label={t.studyAnswer} value={input} onChange={event => { setInput(event.target.value); setRevealed(false); }} disabled={busy || !!pending} />
						<button type="submit" disabled={busy || !!pending || !input.trim()}>{t.checkStudyAnswer}</button>
						<button type="button" disabled={busy || !!pending} onClick={toggle}>{t.tutorialFlip}</button>
					</form>
				</div>
			</div>
			<div className="study__face study__face--back" inert={!flipped}>
				<div className="study__face-content">{solution}<button type="button" disabled={busy || !!pending} onClick={toggle}>{t.flipBack}</button></div>
			</div>
		</div></div> : <button ref={swipeCard} type="button" className={cardClass} aria-pressed={flipped}
			aria-label={(flipped ? answer + '. ' + t.flipBack : prompt + '. ' + t.frontHint)}
			disabled={busy || !!pending} onClick={toggle} onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
			onTouchCancel={() => { touchStart.current = null; }}>
			<span className="study__card-inner">
				<span className="study__face study__face--front" aria-hidden={flipped}><span className="study__face-content">{question}</span></span>
				<span className="study__face study__face--back" aria-hidden={!flipped}><span className="study__face-content">{solution}</span></span>
			</span>
		</button>}
		<div className="study__actions study__ratings" inert={(!flipped && !pending) || blocked} data-visible={(flipped || !!pending) && !blocked}>{ratings.map(rating => (
			<button type="button" key={rating} disabled={busy || (!!pending && pending.rating !== rating)} onClick={() => void confirm(rating, Date.now())}>
				{labels[rating]} <small>{preview ? interval(preview[rating].intervalMs) : '\u00a0'}</small>
			</button>
		))}</div>
		{error && <p role="alert">{error === 'limit' ? t.dayLimit : error === 'conflict' ? t.reviewConflict : t.saveError}</p>}
		{blocked && <button type="button" onClick={onRefresh}>{t.refreshStudy}</button>}
	</main>;
}
