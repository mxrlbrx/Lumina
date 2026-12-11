import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DevIcon } from '../../components/common/icons/DevIcon';
import { LangIcon } from '../../components/common/icons/LangIcon';
import logo from '../../assets/icons/svg/lumina-icon__light__64.svg?raw';
import { useLearning } from '../../store/uiStore';
import './_dashboard.scss';

export function Dashboard() {
	const [params, setParams] = useSearchParams();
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
					<h1>Your learning space</h1>
					<p>A little practice goes a long way.</p>
				</div>
				<div className="dashboard__brand-mark" aria-hidden="true" dangerouslySetInnerHTML={{ __html: logo.replace('fill="#07090E"', 'fill="currentColor"') }} />
			</header>

			<div className="dashboard__switch" role="group" aria-label="Learning path">
				<button type="button" aria-pressed={isLang} onClick={() => { setMode('lang'); setParams({ mode: 'lang' }); }}>Languages</button>
				<button type="button" aria-pressed={!isLang} onClick={() => { setMode('dev'); setParams({ mode: 'dev' }); }}>Development</button>
			</div>

			<section className="dashboard__overview" aria-labelledby="overview-title">
				<div className="dashboard__overview-icon" aria-hidden="true">{isLang ? <LangIcon /> : <DevIcon />}</div>
				<div>
					<p className="dashboard__eyebrow">Your practice</p>
					<h2 id="overview-title">{isLang ? 'Languages' : 'Development'}</h2>
					<p>Build knowledge that stays with you.</p>
				</div>
			</section>

			<section className="dashboard__decks" aria-labelledby="decks-title">
				<div className="dashboard__section-heading">
					<div><h2 id="decks-title">Your decks</h2><p>All your learning, in one place.</p></div>
				</div>
				<div className="dashboard__empty">
					<div className="dashboard__empty-icon" aria-hidden="true">
						<svg width="28" height="28" viewBox="0 0 24 24" fill="none"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H19v15H6.5A2.5 2.5 0 0 0 4 20.5v-15ZM4 20.5A2.5 2.5 0 0 1 6.5 18H20v3H6.5A2.5 2.5 0 0 1 4 18.5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><path d="M8 7h7M8 10h5" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/></svg>
					</div>
					<h3>No decks yet</h3>
					<p>Your {isLang ? 'language' : 'development'} decks will appear here when they’re available.</p>
				</div>
			</section>
			<footer className="dashboard__footer"><span>Made for curious minds.</span><Link to="/welcome">Change your starting point</Link></footer>
		</main>
	);
}
