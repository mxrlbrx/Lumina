import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type LearningMode = 'lang' | 'dev';
export type InterfaceLanguage = 'en' | 'ru';

type LearningState = {
	mode: LearningMode;
	hasStarted: boolean;
	language: InterfaceLanguage;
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
			setLanguage: (language) => set({ language }),
			setMode: (mode) => set({ mode }),
			start: (mode) => set({ mode, hasStarted: true }),
		}),
		{ name: 'lumina-learning' },
	),
);
