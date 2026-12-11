import { Check, Hand, RotateCcw } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useText } from '../../store/i18n';
import { useLearning } from '../../store/uiStore';
import './_tutorial.scss';

export function Tutorial() {
	const t = useText();
	const completeTutorial = useLearning((state) => state.completeTutorial);
	const navigate = useNavigate();
	const { search } = useLocation();
	return (
		<main className="tutorial">
			<header><h1>{t.tutorial}</h1><p>{t.tutorialDescription}</p></header>
			<div className="tutorial__steps">
				<section className="tutorial__step"><span className="tutorial__icon"><Hand aria-hidden="true" /></span><div><h2>{t.tutorialFlip}</h2><p>{t.tutorialFlipText}</p></div></section>
				<section className="tutorial__step"><span className="tutorial__icon"><Check aria-hidden="true" /></span><div><h2>{t.tutorialKnow}</h2><p className="tutorial__phone">{t.tutorialKnowPhone}</p><p className="tutorial__desktop">{t.tutorialKnowDesktop}</p></div></section>
				<section className="tutorial__step"><span className="tutorial__icon"><RotateCcw aria-hidden="true" /></span><div><h2>{t.tutorialLearn}</h2><p className="tutorial__phone">{t.tutorialLearnPhone}</p><p className="tutorial__desktop">{t.tutorialLearnDesktop}</p></div></section>
			</div>
			<p className="tutorial__note">{t.tutorialQueue}</p>
			<button className="tutorial__start" type="button" onClick={() => { completeTutorial(); navigate({ pathname: '/study', search }, { replace: true }); }}>{t.tutorialStart}</button>
		</main>
	);
}
