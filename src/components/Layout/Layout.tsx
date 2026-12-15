import { AnimatedIcon } from '../AnimatedIcon/AnimatedIcon';
import { Link, NavLink, Outlet, useMatch } from 'react-router-dom';
import { useLearning } from '../../store/uiStore';
import { useText } from '../../store/i18n';
import './_layout.scss';

export function Layout() {
	const mode = useLearning((state) => state.mode);
	const t = useText();
	const catalog = useMatch('/cards');
	const deck = useMatch('/decks/*');
	const study = useMatch('/study');
	const tutorial = useMatch('/tutorial');
	const cardsActive = !!(catalog || deck || study || tutorial);
	return (
		<div className={`layout layout--${mode}`}>
			<nav className="navigation" aria-label={t.navigation}>
				<span className="navigation__title">lumina<span>.</span></span>
				<NavLink to="/dashboard" className={({ isActive }) => isActive ? 'navigation__link is-active' : 'navigation__link'}><AnimatedIcon navigation name="home" size={23} /><span>{t.home}</span></NavLink>
				<Link to="/cards" aria-current={cardsActive ? 'page' : undefined} className={cardsActive ? 'navigation__link is-active' : 'navigation__link'}><AnimatedIcon navigation name="book" size={23} /><span>{t.cardsTitle}</span></Link>
				<NavLink to="/progress" className={({ isActive }) => isActive ? 'navigation__link is-active' : 'navigation__link'}><AnimatedIcon navigation name="chart" size={23} /><span>{t.progress}</span></NavLink>
				<NavLink to="/settings" className={({ isActive }) => isActive ? 'navigation__link is-active' : 'navigation__link'}><AnimatedIcon navigation name="settings" size={23} /><span>{t.settings}</span></NavLink>
			</nav>
			<div className="layout__content"><Outlet /></div>
		</div>
	);
}
