import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout/Layout';
import { Onboarding } from './pages/Onboarding/Onboarding';
import { Dashboard } from './pages/Dashboard/Dashboard';
import { Study } from './pages/Study/Study';
import { useLearning } from './store/uiStore';

export function App() {
	const hasStarted = useLearning((state) => state.hasStarted);
	return (
		<Routes>
			<Route path="/" element={hasStarted ? <Navigate to="/dashboard" replace /> : <Onboarding />} />
			<Route path="/welcome" element={<Onboarding />} />
			<Route element={<Layout />}>
				<Route path="/dashboard" element={<Dashboard />} />
				<Route path="/study" element={<Study />} />
			</Route>
		</Routes>
	);
}
