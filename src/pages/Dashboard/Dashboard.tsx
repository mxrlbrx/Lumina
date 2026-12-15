import { useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Code2, Globe } from 'lucide-react';
import { Library } from '../../components/DeckCard/Library';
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
				<div className="dashboard__overview-icon" aria-hidden="true">{isLang ? <Globe /> : <Code2 />}</div>
				<div>
					<p className="dashboard__eyebrow">{t.practice}</p>
					<h2 id="overview-title">{isLang ? t.languages : t.development}</h2>
					<p>{t.buildKnowledge}</p>
				</div>
			</section>

			<Library key={mode} mode={mode} />
			<footer className="dashboard__footer"><span>{t.curious}</span><Link to="/welcome">{t.changeStart}</Link></footer>
		</main>
	);
}
