import { Navigate, Route, Routes } from 'react-router-dom';
import { useEffect } from 'react';
import { Layout } from './components/Layout/Layout';
import { Onboarding } from './pages/Onboarding/Onboarding';
import { Dashboard } from './pages/Dashboard/Dashboard';
import { Study } from './pages/Study/Study';
import { Settings } from './pages/Settings/Settings';
import { useLearning } from './store/uiStore';

export function App() {
	const hasStarted = useLearning((state) => state.hasStarted);
	const language = useLearning((state) => state.language);
	useEffect(() => { document.documentElement.lang = language; }, [language]);
	return (
		<Routes>
			<Route path="/" element={hasStarted ? <Navigate to="/dashboard" replace /> : <Onboarding />} />
			<Route path="/welcome" element={<Onboarding />} />
			<Route element={<Layout />}>
				<Route path="/dashboard" element={<Dashboard />} />
				<Route path="/study" element={<Study />} />
				<Route path="/settings" element={<Settings />} />
			</Route>
		</Routes>
	);
}
