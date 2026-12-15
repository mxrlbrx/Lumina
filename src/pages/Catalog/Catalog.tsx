import { Library } from '../../components/DeckCard/Library';
import { useLearning } from '../../store/uiStore';
import { useText } from '../../store/i18n';
import '../Dashboard/_dashboard.scss';
export function Catalog() {
	const mode = useLearning(s => s.mode);
	const setMode = useLearning(s => s.setMode);
	const t = useText();
	return <main className={'dashboard dashboard--' + mode}>
		<header className="dashboard__header"><div><h1>{t.cardsTitle}</h1></div></header>
		<div className="dashboard__switch" role="group" aria-label={t.learningPath}>
			<button aria-pressed={mode === 'lang'} onClick={() => setMode('lang')}>{t.languages}</button>
			<button aria-pressed={mode === 'dev'} onClick={() => setMode('dev')}>{t.development}</button>
		</div>
		<Library key={mode} mode={mode} catalog />
	</main>;
}
