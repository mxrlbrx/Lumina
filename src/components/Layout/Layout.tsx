import { BarChart3, BookOpen, House, Settings } from 'lucide-react';
import { NavLink, Outlet } from 'react-router-dom';
import { useLearning } from '../../store/uiStore';
import { useText } from '../../store/i18n';
import './_layout.scss';

export function Layout() {
	const mode = useLearning((state) => state.mode);
	const t = useText();
	return (
		<div className={`layout layout--${mode}`}>
			<nav className="navigation" aria-label={t.navigation}>
				<span className="navigation__title">lumina<span>.</span></span>
				<NavLink to="/dashboard" className={({ isActive }) => isActive ? 'navigation__link is-active' : 'navigation__link'}><House aria-hidden="true" /><span>{t.home}</span></NavLink>
				<NavLink to="/study" className={({ isActive }) => isActive ? 'navigation__link is-active' : 'navigation__link'}><BookOpen aria-hidden="true" /><span>{t.study}</span></NavLink>
				<NavLink to="/progress" className={({ isActive }) => isActive ? 'navigation__link is-active' : 'navigation__link'}><BarChart3 aria-hidden="true" /><span>{t.progress}</span></NavLink>
				<NavLink to="/settings" className={({ isActive }) => isActive ? 'navigation__link is-active' : 'navigation__link'}><Settings aria-hidden="true" /><span>{t.settings}</span></NavLink>
			</nav>
			<div className="layout__content"><Outlet /></div>
		</div>
	);
}
