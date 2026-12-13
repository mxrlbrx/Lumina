import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Layout } from './components/Layout/Layout';
import { Onboarding } from './pages/Onboarding/Onboarding';
import { useLearning } from './store/uiStore';
import { useText } from './store/i18n';

const Dashboard = lazy(() => import('./pages/Dashboard/Dashboard').then((module) => ({ default: module.Dashboard })));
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
	const [catalogError, setCatalogError] = useState(false);
	useEffect(() => {
		let active = true;
		void Promise.all([import('./data/catalog'), import('./data/decks'), import('./data/Lumina-Cards-400.json')]).then(([{ importCatalog }, { deckRepository }, { default: catalog }]) => importCatalog(deckRepository, catalog)).catch(() => { if (active) setCatalogError(true); });
		return () => { active = false; };
	}, []);
	useEffect(() => { document.documentElement.lang = language; }, [language]);
	return (
		<><div role="alert">{catalogError && t.catalogError}</div><Suspense fallback={<main className="route-loading" role="status">{t.loading}</main>}><Routes>
			<Route path="/" element={hasStarted ? <Navigate to="/dashboard" replace /> : <Onboarding />} />
			<Route path="/welcome" element={<Onboarding />} />
			<Route element={<Layout />}>
				<Route path="/dashboard" element={<Dashboard />} />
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
