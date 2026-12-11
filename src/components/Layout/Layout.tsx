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
				<NavLink to="/dashboard" className={({ isActive }) => isActive ? 'navigation__link is-active' : 'navigation__link'}>
					<svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9Zm6 11v-7h6v7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg><span>{t.home}</span>
				</NavLink>
				<NavLink to="/study" className={({ isActive }) => isActive ? 'navigation__link is-active' : 'navigation__link'}>
					<svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M12 6c-2-2-5-2-9-1v13c4-1 7-1 9 1m0-13c2-2 5-2 9-1v13c-4-1-7-1-9 1m0-13v13" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg><span>{t.study}</span>
				</NavLink>
				<NavLink to="/settings" className={({ isActive }) => isActive ? 'navigation__link is-active' : 'navigation__link'}>
					<svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7Z M19 12a7 7 0 0 0-.1-1.2l1.5-1.1-1.5-2.6-1.8.7a7 7 0 0 0-2-1.2l-.3-1.9h-3l-.3 1.9a7 7 0 0 0-2 1.2l-1.8-.7-1.5 2.6 1.5 1.1a7 7 0 0 0 0 2.4l-1.5 1.1 1.5 2.6 1.8-.7a7 7 0 0 0 2 1.2l.3 1.9h3l.3-1.9a7 7 0 0 0 2-1.2l1.8.7 1.5-2.6-1.5-1.1c.1-.4.1-.8.1-1.2Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" /></svg><span>{t.settings}</span>
				</NavLink>
			</nav>
			<div className="layout__content"><Outlet /></div>
		</div>
	);
}
