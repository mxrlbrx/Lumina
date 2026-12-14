export const srsConfig = {
	id: 'lumina-fsrs7-v1',
	version: 'FSRS-7',
	libraryVersion: '6.0.1',
	profileVersion: 1,
	desiredRetention: 0.90,
	enableShortTerm: true,
	learningSteps: ['1m', '10m'],
	relearningSteps: ['10m'],
	graduatingInterval: 1,
	maximumInterval: 365,
	enableFuzz: false,
	allowModelOverride: false,
} as const;
export type SrsConfig = typeof srsConfig;
