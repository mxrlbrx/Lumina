import { AnimatedIcon } from '../../AnimatedIcon/AnimatedIcon';
import { useText } from '../../../store/i18n';
import './_studyMode.scss';

type StudyModeProps = {
	activeMode: 'lang' | 'dev';
	onChange: (mode: 'lang' | 'dev') => void;
};

export function StudyMode({ activeMode, onChange }: StudyModeProps) {
	const t = useText();
	return (
		<div className="study-mode" role="group" aria-label={t.choosePath}>
			<button type="button" aria-pressed={activeMode === 'lang'}
				className={`study-mode__card study-mode__card--lang ${activeMode === 'lang' ? 'is-active' : ''}`}
				onClick={() => onChange('lang')}
			>
				<div className="study-mode__icon-wrapper">
					<AnimatedIcon name="earth" />
				</div>
				<p className="study-mode__description">{t.languages}</p>
			</button>

			<button type="button" aria-pressed={activeMode === 'dev'}
				className={`study-mode__card study-mode__card--dev ${activeMode === 'dev' ? 'is-active' : ''}`}
				onClick={() => onChange('dev')}
			>
				<div className="study-mode__icon-wrapper">
					<AnimatedIcon name="code" />
				</div>
				<p className="study-mode__description">{t.development}</p>
			</button>
		</div>
	);
}
