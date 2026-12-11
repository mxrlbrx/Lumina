import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DevIcon } from '../../components/common/icons/DevIcon';
import { LangIcon } from '../../components/common/icons/LangIcon';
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
				<div className="dashboard__overview-icon" aria-hidden="true">{isLang ? <LangIcon /> : <DevIcon />}</div>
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
				<div className="dashboard__empty">
					<div className="dashboard__empty-icon" aria-hidden="true">
						<svg width="28" height="28" viewBox="0 0 24 24" fill="none"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v15H6.5A2.5 2.5 0 0 0 4 20.5v-15ZM4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 18.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><path d="M8 7h7M8 10h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>
					</div>
					<h3>{t.noDecks}</h3>
					<p>{isLang ? t.languageDecksEmpty : t.developmentDecksEmpty}</p>
				</div>
			</section>
			<footer className="dashboard__footer"><span>{t.curious}</span><Link to="/welcome">{t.changeStart}</Link></footer>
		</main>
	);
}
