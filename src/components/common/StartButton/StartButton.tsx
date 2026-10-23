import './_startButton.scss';

type StartButtonProps = {
	mode: 'lang' | 'dev';
};

export function StartButton({ mode }: StartButtonProps) {
	return <button className={`start-button start-button--${mode}`}>Start Learning</button>;
}
