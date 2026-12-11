import './_startButton.scss';

type StartButtonProps = {
	mode: 'lang' | 'dev';
	onClick: () => void;
};

export function StartButton({ mode, onClick }: StartButtonProps) {
	return <button type="button" className={`start-button start-button--${mode}`} onClick={onClick}>Start learning</button>;
}
