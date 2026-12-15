import { useEffect, useState } from 'react';
import { liveQuery } from 'dexie';
import { Link } from 'react-router-dom';
import { deckRepository } from '../../data/decks';
import type { CatalogCard, CatalogDeck } from '../../data/catalog';
import type { Deck } from '../../data/decks';
import { useLearning } from '../../store/uiStore';
import { useText } from '../../store/i18n';

export function BuiltinDeck({ id }: { id: string }) {
	const t = useText();
	const mode = useLearning(s => s.mode);
	const [data, setData] = useState<{ deck?: CatalogDeck; cards: CatalogCard[]; destinations: Deck[] }>();
	const [error, setError] = useState(false);
	const [destination, setDestination] = useState('');
	const [pending, setPending] = useState(false);
	const [copied, setCopied] = useState<string>();
	useEffect(() => {
		const sub = liveQuery(async () => ({
			deck: await deckRepository.catalogDecks.get(id),
			cards: await deckRepository.catalogCards.where('deckId').equals(id).sortBy('order'),
			destinations: await deckRepository.listDecks(mode),
		})).subscribe({ next: setData, error: () => setError(true) });
		return () => sub.unsubscribe();
	}, [id, mode]);
	if (!data) return <main className="editor"><p role={error ? 'alert' : 'status'}>{error ? t.storageError : t.loading}</p></main>;
	if (!data.deck || data.deck.track !== (mode === 'lang' ? 'en' : 'js')) return <main className="editor"><p>{t.notFound}</p><Link to="/cards">{t.fullCatalog}</Link></main>;
	const target = destination || data.destinations[0]?.id;
	async function copy(card: CatalogCard) {
		if (!target || pending) return;
		setPending(true); setError(false); setCopied(undefined);
		try { await deckRepository.copyBuiltinCard(card.id, target); setCopied(card.id); }
		catch { setError(true); }
		finally { setPending(false); }
	}
	return <main className="editor">
		<Link className="editor__back" to="/cards">{t.fullCatalog}</Link><h1>{data.deck.title}</h1>
		<Link className="editor__study" to={'/study?deck=' + encodeURIComponent(id)}>{t.studyDeck}</Link>
		<section className="editor__panel editor__form">
			<label htmlFor="copy-destination">{t.copyDestination}</label>
			{data.destinations.length ? <select id="copy-destination" value={target} onChange={e => setDestination(e.target.value)}>{data.destinations.map(d => <option key={d.id} value={d.id}>{d.title}</option>)}</select> : <Link to="/decks/new">{t.createDeck}</Link>}
			{error && <p role="alert">{t.saveError}</p>}
		</section>
		<ul className="editor__cards">{data.cards.map(card => <li className="editor__card" key={card.id}><div><strong>{card.forward.prompt}</strong><p>{card.forward.answer}</p></div>
			<button type="button" disabled={!target || pending} onClick={() => void copy(card)}>{copied === card.id ? t.copiedMaterial : t.copyMaterial}</button>
		</li>)}</ul>
	</main>;
}
