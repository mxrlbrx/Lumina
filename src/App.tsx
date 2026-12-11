import { Route, Routes } from 'react-router-dom';
import { Layout } from './components/Layout/Layout';
import { Onboarding } from './pages/Onboarding/Onboarding';
import { Dashboard } from './pages/Dashboard/Dashboard';

export function App() {
	return (
		<Routes>
			<Route element={<Layout />}>
				<Route path="/" element={<Onboarding />} />
				<Route path="/dashboard" element={<Dashboard />} />
			</Route>
		</Routes>
	);
}
