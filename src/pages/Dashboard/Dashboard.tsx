import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BookOpen, Code2, Globe } from 'lucide-react';
import { AnimatedIcon } from '../../components/AnimatedIcon/AnimatedIcon';
import { useDecks } from '../../data/useDecks';
import logo from '../../assets/icons/svg/lumina-icon__light__64.svg?raw';
import { useLearning } from '../../store/uiStore';
import { useText } from '../../store/i18n';
import './_dashboard.scss';

export function Dashboard() {
	const [params, setParams] = useSearchParams();
	const t = useText();
	const savedMode = useLearning((state) => state.mode);
	const setMode = useLearning((state) => state.setMode);
	const requestedMode = params.get('mode');
	const mode = requestedMode === 'dev' || requestedMode === 'lang' ? requestedMode : savedMode;
	useEffect(() => {
		if (requestedMode === 'dev' || requestedMode === 'lang') setMode(requestedMode);
	}, [requestedMode, setMode]);
	const isLang = mode === 'lang';
	const { data: decks, error: decksError } = useDecks(mode);

	return (
		<main className={`dashboard dashboard--${mode}`}>
			<header className="dashboard__header">
				<div>
					<span className="dashboard__brand">lumina<span>.</span></span>
					<h1>{t.space}</h1>
					<p>{t.motto}</p>
				</div>
				<div className="dashboard__brand-mark" aria-hidden="true" dangerouslySetInnerHTML={{ __html: logo.replace('fill="#07090E"', 'fill="currentColor"') }} />
			</header>

			<div className="dashboard__switch" role="group" aria-label={t.learningPath}>
				<button type="button" aria-pressed={isLang} onClick={() => { setMode('lang'); setParams({ mode: 'lang' }); }}>{t.languages}</button>
				<button type="button" aria-pressed={!isLang} onClick={() => { setMode('dev'); setParams({ mode: 'dev' }); }}>{t.development}</button>
			</div>

			<section className="dashboard__overview" aria-labelledby="overview-title">
				<div className="dashboard__overview-icon" aria-hidden="true">{isLang ? <Globe /> : <Code2 />}</div>
				<div>
					<p className="dashboard__eyebrow">{t.practice}</p>
					<h2 id="overview-title">{isLang ? t.languages : t.development}</h2>
					<p>{t.buildKnowledge}</p>
				</div>
			</section>

			<section className="dashboard__decks" aria-labelledby="decks-title">
				<div className="dashboard__section-heading">
					<div><h2 id="decks-title">{t.decks}</h2><p>{t.decksDescription}</p></div>
				</div>
				<div className="dashboard__deck-actions"><Link className="dashboard__create" to="/decks/new"><AnimatedIcon name="plus" size={18} />{t.createDeck}</Link><Link className="dashboard__demo" to="/study">{t.demoPractice}</Link></div>
				{decksError ? <p className="dashboard__status" role="alert">{t.storageError}</p> : !decks ? <p className="dashboard__status" role="status">{t.loading}</p> : decks.filter((deck) => deck.mode === mode).length > 0 ? <ul className="dashboard__deck-list">{decks.filter((deck) => deck.mode === mode).map((deck) => <li key={deck.id}><Link to={`/decks/${deck.id}`}><AnimatedIcon name="book" size={22} /><span>{deck.title}</span></Link></li>)}</ul> : <div className="dashboard__empty">
					<div className="dashboard__empty-icon" aria-hidden="true">
						<BookOpen size={28} aria-hidden="true" />
					</div>
					<h3>{t.noDecks}</h3>
					<p>{isLang ? t.languageDecksEmpty : t.developmentDecksEmpty}</p>
				</div>}
			</section>
			<footer className="dashboard__footer"><span>{t.curious}</span><Link to="/welcome">{t.changeStart}</Link></footer>
		</main>
	);
}
