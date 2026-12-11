import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { StartButton } from '../../components/common/StartButton/StartButton';
import { StudyMode } from '../../components/common/StudyMode/StudyMode';
import { useLearning } from '../../store/uiStore';
import './_onboarding.scss';

export function Onboarding() {
	const mode = useLearning((state) => state.mode);
	const start = useLearning((state) => state.start);
	const [activeMode, setActiveMode] = useState(mode);
	const navigate = useNavigate();
	return (
		<main className="onboarding">
			<StudyMode activeMode={activeMode} onChange={setActiveMode} />
			<div className="onboarding__content">
				<h1 className="onboarding__head">Lumina</h1>

				<p className="onboarding__description">
					Master languages. Master code. Train your brain with neural spaced repetition
				</p>
			</div>

			<StartButton mode={activeMode} onClick={() => { start(activeMode); navigate('/dashboard', { replace: true }); }} />
		</main>
	);
}
