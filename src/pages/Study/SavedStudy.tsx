import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatedIcon } from '../../components/AnimatedIcon/AnimatedIcon';
import { deckRepository, StudyLimitReached } from '../../data/decks';
import { ReviewConflict, type Confirmation } from '../../data/review';
import { makeStudyAttempt, planStudy, studyDay, type StudyFormat } from '../../data/study-queue';
import type { Rating, Task } from '../../data/scheduling';
import type { AnswerResult } from '../../data/answer-check';
import { confirmStudyAnswer, prepareStudyAnswer, ratings } from '../../data/study-session';
import type { LearningMode } from '../../store/uiStore';
import { useLearning } from '../../store/uiStore';
import { useText } from '../../store/i18n';

type Plan = ReturnType<typeof planStudy>;
type Active = { kind: 'active'; task: NonNullable<Plan['task']>; attempt: ReturnType<typeof makeStudyAttempt>; memory: Task };
type Screen = Active | { kind: 'loading' | 'missing' | 'error' } | { kind: 'done'; nextAt?: number; limited: boolean };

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
			<p role="status">{total ? t.complete : t.noDue}</p>
			{total > 0 && <>
				<p>{t.reviewsDone} · {total}</p>
				<p>{ratings.map(rating => ratingLabels(t)[rating] + ' ' + totals[rating]).join(' · ')}</p>
			</>}
			{screen.limited && <p>{t.dayLimit}</p>}
			{screen.nextAt && <p>{t.nextDue} · {new Date(screen.nextAt).toLocaleString()}</p>}
			<button type="button" onClick={refresh}>{t.refreshStudy}</button>
			{!ahead && screen.nextAt && <Link to={href + '&all=1'}>{t.reviewAll}</Link>}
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
	const [result, setResult] = useState<AnswerResult>();
	const [preview, setPreview] = useState<Record<Rating, { intervalMs: number }>>();
	const [pending, setPending] = useState<Confirmation>();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<'write' | 'conflict' | 'limit'>();
	const lock = useRef(false);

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
		} catch { setError('write'); }
		finally { lock.current = false; setBusy(false); }
	}
	async function confirm(rating: Rating, now: number) {
		if (lock.current || !revealed || (pending && pending.rating !== rating)) return;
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
	function interval(ms: number) {
		const unit = ms >= 86400000 ? 'day' : ms >= 3600000 ? 'hour' : 'minute';
		const divisor = unit === 'day' ? 86400000 : unit === 'hour' ? 3600000 : 60000;
		return new Intl.NumberFormat(language, { style:'unit', unit, maximumFractionDigits:1 }).format(ms / divisor);
	}

	return <main className="study">
		<h1 className="study__sr-only">{t.studyCards}</h1>
		<section className="study__complete study__task">
			{'question' in content && content.question.instruction && <p>{content.question.instruction}</p>}
			{'question' in content && content.question.promptFormat === 'code' ? <pre>{prompt}</pre> : <strong>{prompt}</strong>}
			{typing && !revealed && <form onSubmit={event => { event.preventDefault(); void show(true); }}>
				<textarea aria-label={t.studyAnswer} value={input} onChange={event => setInput(event.target.value)} disabled={busy} />
				<button type="submit" disabled={busy || !input.trim()}>{t.checkStudyAnswer}</button>
			</form>}
			{revealed ? <div aria-live="polite">
				{result && <p>{result.status === 'correct' ? t.studyCorrect : result.status === 'incorrect' ? t.studyIncorrect : t.studySelfCheck}</p>}
				{input.trim() && <p>{t.studyAnswer} · {input}</p>}
				<pre>{answer}</pre>
			</div> : <button className="study__reveal" type="button" aria-label={t.tutorialFlip} title={t.tutorialFlip} disabled={busy} onClick={() => void show(false)}><AnimatedIcon name="repeat" /></button>}
		</section>
		{revealed && !blocked && <div className="study__actions study__ratings">{ratings.map(rating => (
			<button type="button" key={rating} disabled={busy || (!!pending && pending.rating !== rating)} onClick={() => void confirm(rating, Date.now())}>
				{labels[rating]} {preview && <small>{interval(preview[rating].intervalMs)}</small>}
			</button>
		))}</div>}
		{error && <p role="alert">{error === 'limit' ? t.dayLimit : error === 'conflict' ? t.reviewConflict : t.saveError}</p>}
		{blocked && <button type="button" onClick={onRefresh}>{t.refreshStudy}</button>}
	</main>;
}
