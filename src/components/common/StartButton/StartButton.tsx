import './_startButton.scss';
import { useText } from '../../../store/i18n';

type StartButtonProps = {
	mode: 'lang' | 'dev';
	onClick: () => void;
};

export function StartButton({ mode, onClick }: StartButtonProps) {
	const t = useText();
	return <button type="button" className={`start-button start-button--${mode}`} onClick={onClick}>{t.start}</button>;
}
