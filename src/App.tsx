import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Layout } from './components/Layout/Layout';
import { Onboarding } from './pages/Onboarding/Onboarding';
import { useLearning } from './store/uiStore';
import { useText } from './store/i18n';

const Dashboard = lazy(() => import('./pages/Dashboard/Dashboard').then((module) => ({ default: module.Dashboard })));
const Catalog = lazy(() => import('./pages/Catalog/Catalog').then(module => ({ default: module.Catalog })));
const Study = lazy(() => import('./pages/Study/Study').then((module) => ({ default: module.Study })));
const Settings = lazy(() => import('./pages/Settings/Settings').then((module) => ({ default: module.Settings })));
const Tutorial = lazy(() => import('./pages/Tutorial/Tutorial').then((module) => ({ default: module.Tutorial })));
const DeckEditor = lazy(() => import('./pages/DeckEditor/DeckEditor').then((module) => ({ default: module.DeckEditor })));
const Progress = lazy(() => import('./pages/Progress/Progress').then((module) => ({ default: module.Progress })));

export function App() {
	const hasStarted = useLearning((state) => state.hasStarted);
	const language = useLearning((state) => state.language);
	const tutorialComplete = useLearning((state) => state.tutorialComplete);
	const location = useLocation();
	const t = useText();
	const [catalogError, setCatalogError] = useState<'catalogError' | 'blockedUpgrade' | 'migrationFailure' | null>(null);
	useEffect(() => {
		let active = true;
		let unsubscribe: (() => void) | undefined;
		void Promise.all([import('./data/catalog'), import('./data/decks'), import('./data/Lumina-Cards-400.json')])
			.then(async ([{ importCatalog }, { deckRepository }, { default: catalog }]) => {
				if (!active) return;
				const blocked = () => setCatalogError('blockedUpgrade');
				deckRepository.on('blocked', blocked);
				unsubscribe = () => deckRepository.on('blocked').unsubscribe(blocked);
				try {
					await deckRepository.open();
					await importCatalog(deckRepository, catalog);
					if (active) setCatalogError(null);
				} catch {
					if (active) setCatalogError(deckRepository.migrationError ? 'migrationFailure' : 'catalogError');
				}
			}).catch(() => { if (active) setCatalogError('catalogError'); });
		return () => { active = false; unsubscribe?.(); };
	}, []);
	useEffect(() => { document.documentElement.lang = language; }, [language]);
	return (
		<><div role="alert">{catalogError && t[catalogError]}</div><Suspense fallback={<main className="route-loading" role="status">{t.loading}</main>}><Routes>
			<Route path="/" element={hasStarted ? <Navigate to="/dashboard" replace /> : <Onboarding />} />
			<Route path="/welcome" element={<Onboarding />} />
			<Route element={<Layout />}>
				<Route path="/dashboard" element={<Dashboard />} />
				<Route path="/cards" element={<Catalog />} />
				<Route path="/decks/new" element={<DeckEditor />} />
				<Route path="/decks/:id" element={<DeckEditor />} />
				<Route path="/study" element={tutorialComplete ? <Study /> : <Navigate to={{ pathname: '/tutorial', search: location.search }} replace />} />
				<Route path="/tutorial" element={<Tutorial />} />
				<Route path="/settings" element={<Settings />} />
				<Route path="/progress" element={<Progress />} />
			</Route>
		</Routes></Suspense></>
	);
}
