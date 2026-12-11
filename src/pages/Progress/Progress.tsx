import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useProgress } from '../../data/useDecks';
import { isDue } from '../../data/scheduling';
import { useText } from '../../store/i18n';
import { useLearning, type LearningMode } from '../../store/uiStore';
import './_progress.scss';

function ProgressContent({ mode }: { mode: LearningMode }) {
	const t = useText();
	const language = useLearning((state) => state.language);
	const { data, error } = useProgress(mode);
	const [now, setNow] = useState(Date.now);
	useEffect(() => { const timer = window.setInterval(() => setNow(Date.now()), 60000); return () => window.clearInterval(timer); }, []);
	if (error) return <p role="alert">{t.storageError}</p>;
	if (!data) return <p role="status">{t.loading}</p>;
	if (!data.cards.length) return <div className="progress-page__empty"><p>{t.noProgress}</p><Link to="/dashboard">{t.returnHome}</Link></div>;
	const byCard = new Map(data.progress.map((entry) => [entry.cardId, entry]));
	const due = data.cards.filter((card) => isDue(byCard.get(card.id), now)).length;
	const last = data.reviews.reduce((latest, entry) => Math.max(latest, entry.reviewedAt), 0);
	return <><div className="progress-page__grid"><div><span>{t.dueNow}</span><strong>{due}</strong></div><div><span>{t.totalCards}</span><strong>{data.cards.length}</strong></div><div><span>{t.reviewsDone}</span><strong>{data.reviews.length}</strong></div><div><span>{t.lastReview}</span><strong className="progress-page__date">{last ? new Intl.DateTimeFormat(language === 'ru' ? 'ru-RU' : 'en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(last) : t.never}</strong></div></div><p className="progress-page__note">{t.progressNote}</p></>;
}
export function Progress() {
	const t = useText();
	const mode = useLearning((state) => state.mode);
	return <main className="progress-page"><header><h1>{t.progress}</h1><p>{t.progressDescription}</p></header><ProgressContent key={mode} mode={mode} /></main>;
}
