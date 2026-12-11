import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type LearningMode = 'lang' | 'dev';

type LearningState = {
	mode: LearningMode;
	hasStarted: boolean;
	setMode: (mode: LearningMode) => void;
	start: (mode: LearningMode) => void;
};

export const useLearning = create<LearningState>()(
	persist(
		(set) => ({
			mode: 'lang',
			hasStarted: false,
			setMode: (mode) => set({ mode }),
			start: (mode) => set({ mode, hasStarted: true }),
		}),
		{ name: 'lumina-learning' },
	),
);
