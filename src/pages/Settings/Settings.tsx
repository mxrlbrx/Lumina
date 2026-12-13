import { useText } from '../../store/i18n';
import { useLearning } from '../../store/uiStore';
import { Link } from 'react-router-dom';
import { AnimatedIcon } from '../../components/AnimatedIcon/AnimatedIcon';
import { BackupSettings } from './BackupSettings';
import './_settings.scss';

export function Settings() {
	const t = useText();
	const language = useLearning((state) => state.language);
	const setLanguage = useLearning((state) => state.setLanguage);
	return (
		<main className="settings">
			<header><h1>{t.settings}</h1><p>{t.settingsDescription}</p></header>
			<section className="settings__section" aria-labelledby="language-title">
				<h2 id="language-title">{t.interfaceLanguage}</h2>
				<p>{t.languageDescription}</p>
				<div className="settings__choices" role="group" aria-labelledby="language-title">
					<button type="button" lang="en" aria-pressed={language === 'en'} onClick={() => setLanguage('en')}>{t.english}</button>
					<button type="button" lang="ru" aria-pressed={language === 'ru'} onClick={() => setLanguage('ru')}>{t.russian}</button>
				</div>
			</section>
			<BackupSettings />
			<Link className="settings__tutorial" to="/tutorial"><AnimatedIcon name="book" size={20} /><span>{t.showTutorial}</span><AnimatedIcon name="chevron" size={20} /></Link>
		</main>
	);
}
