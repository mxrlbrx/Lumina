import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type LearningMode = 'lang' | 'dev';
export type InterfaceLanguage = 'en' | 'ru';

type LearningState = {
	mode: LearningMode;
	hasStarted: boolean;
	language: InterfaceLanguage;
	tutorialComplete: boolean;
	completeTutorial: () => void;
	setLanguage: (language: InterfaceLanguage) => void;
	setMode: (mode: LearningMode) => void;
	start: (mode: LearningMode) => void;
};

export const useLearning = create<LearningState>()(
	persist(
		(set) => ({
			mode: 'lang',
			hasStarted: false,
			language: 'en',
			tutorialComplete: false,
			completeTutorial: () => set({ tutorialComplete: true }),
			setLanguage: (language) => set({ language }),
			setMode: (mode) => set({ mode }),
			start: (mode) => set({ mode, hasStarted: true }),
		}),
		{ name: 'lumina-learning' },
	),
);
