import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { Link } from 'react-router-dom';
import { deckRepository } from '../../data/decks';
import { listLibrary, type LibraryDeck } from '../../data/library';
import type { LearningMode } from '../../store/uiStore';
import { useText } from '../../store/i18n';
import { DeckCard } from './DeckCard';

export function Library({ mode, catalog = false }: { mode: LearningMode; catalog?: boolean }) {
	const t = useText();
	const [filter, setFilter] = useState('all');
	const [data, setData] = useState<LibraryDeck[]>();
	const [error, setError] = useState(false);
	useEffect(() => {
		let active = true;
		const update = () => { void listLibrary(deckRepository, mode, Date.now()).then(value => { if (active) setData(value); }).catch(() => { if (active) setError(true); }); };
		const subscription = liveQuery(() => listLibrary(deckRepository, mode, Date.now())).subscribe({
			next: setData, error: () => setError(true),
		});
		const timer = setInterval(update, 60000);
		return () => { active = false; subscription.unsubscribe(); clearInterval(timer); };
	}, [mode]);
	if (error) return <p role="alert">{t.storageError}</p>;
	if (!data) return <p role="status">{t.loading}</p>;
	const groups = catalog ? [filter] : ['builtin', 'custom'];
	return <>
		<div className="dashboard__deck-actions"><Link className="dashboard__create" to="/decks/new">{t.createDeck}</Link>
			{!catalog && <Link className="dashboard__demo" to="/cards">{t.fullCatalog}</Link>}
			<Link className="dashboard__demo" to="/study">{t.demoPractice}</Link></div>
		{catalog && <div className="library-filters" role="group" aria-label={t.deckFilter}>{['all','builtin','custom'].map((value, i) => <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{[t.allDecks,t.readyDecks,t.myDecks][i]}</button>)}</div>}
		{groups.map(group => {
			const decks = data.filter(d => group === 'all' || d.source === group);
			return <section className="library-section" key={group}>
				{!catalog && <h2>{group === 'builtin' ? t.readyDecks : t.myDecks}</h2>}
				{decks.length ? <ul className="library-grid">{decks.map(deck => <li key={deck.id}><DeckCard deck={deck} /></li>)}</ul> : <p className="dashboard__status">{group === 'custom' ? t.noDecks : t.noAvailableDecks}</p>}
			</section>;
		})}
	</>;
}
