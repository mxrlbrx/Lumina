import { NavLink, Outlet } from 'react-router-dom';
import { useLearning } from '../../store/uiStore';
import './_layout.scss';

export function Layout() {
	const mode = useLearning((state) => state.mode);
	return (
		<div className={`layout layout--${mode}`}>
			<nav className="navigation" aria-label="Main navigation">
				<span className="navigation__title">lumina<span>.</span></span>
				<NavLink to="/dashboard" className={({ isActive }) => isActive ? 'navigation__link is-active' : 'navigation__link'}>
					<svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-9Zm6 11v-7h6v7" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg><span>Home</span>
				</NavLink>
				<NavLink to="/study" className={({ isActive }) => isActive ? 'navigation__link is-active' : 'navigation__link'}>
					<svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M12 6c-2-2-5-2-9-1v13c4-1 7-1 9 1m0-13c2-2 5-2 9-1v13c-4-1-7-1-9 1m0-13v13" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg><span>Study</span>
				</NavLink>
			</nav>
			<div className="layout__content"><Outlet /></div>
		</div>
	);
}
