import { useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AnimatedIcon } from '../../components/AnimatedIcon/AnimatedIcon';
import { deckRepository, type Card } from '../../data/decks';
import { BuiltinDeck } from '../Catalog/BuiltinDeck';
import { useDeck } from '../../data/useDecks';
import { useText } from '../../store/i18n';
import { useLearning } from '../../store/uiStore';
import './_deckEditor.scss';

function NewDeck() {
	const t = useText();
	const mode = useLearning((state) => state.mode);
	const navigate = useNavigate();
	const [title, setTitle] = useState('');
	const [pending, setPending] = useState(false);
	const [error, setError] = useState(false);
	async function submit(event: FormEvent) {
		event.preventDefault();
		if (!title.trim() || pending) return;
		setPending(true); setError(false);
		try { const deck = await deckRepository.createDeck(mode, title); navigate(`/decks/${deck.id}`, { replace: true }); }
		catch { setError(true); setPending(false); }
	}
	return <main className="editor"><Link className="editor__back" to="/dashboard">{t.returnHome}</Link><h1>{t.newDeck}</h1><form className="editor__panel editor__form" onSubmit={submit}><label htmlFor="deck-title">{t.deckName}</label><input id="deck-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={100} required autoFocus /><button className="editor__primary" disabled={pending || !title.trim()}>{pending ? t.saving : t.createDeck}</button>{error && <p role="alert" className="editor__error">{t.saveError}</p>}</form></main>;
}

function ExistingDeck({ id }: { id: string }) {
	const t = useText();
	const mode = useLearning((state) => state.mode);
	const navigate = useNavigate();
	const { data, error } = useDeck(id);
	const [titleDraft, setTitleDraft] = useState<string | null>(null);
	const [front, setFront] = useState('');
	const [back, setBack] = useState('');
	const [editing, setEditing] = useState<string | null>(null);
	const [pending, setPending] = useState(false);
	const [saveError, setSaveError] = useState(false);
	async function run(action: () => Promise<unknown>) {
		if (pending) return false;
		setPending(true); setSaveError(false);
		try { await action(); return true; } catch { setSaveError(true); return false; } finally { setPending(false); }
	}
	async function submitCard(event: FormEvent) {
		event.preventDefault();
		if (!front.trim() || !back.trim()) return;
		if (await run(() => deckRepository.saveCard(id, { front, back }, editing ?? undefined))) { setFront(''); setBack(''); setEditing(null); }
	}
	function editCard(card: Card) { setEditing(card.id); setFront(card.front); setBack(card.back); document.getElementById('card-front')?.focus(); }
	if (error) return <main className="editor"><p role="alert">{t.storageError}</p><Link className="editor__back" to="/dashboard">{t.returnHome}</Link></main>;
	if (!data) return <main className="editor"><p role="status">{t.loading}</p></main>;
	if (!data.deck) return <BuiltinDeck id={id} />;
	if (data.deck.mode !== mode) return <main className="editor"><p>{t.notFound}</p><Link className="editor__back" to="/dashboard">{t.returnHome}</Link></main>;
	const { deck, cards } = data;
	return (
		<main className="editor">
			<Link className="editor__back" to="/dashboard">{t.returnHome}</Link>
			<h1>{t.editDeck}</h1>
			<form className="editor__panel editor__form" onSubmit={async (event) => { event.preventDefault(); if (await run(() => deckRepository.renameDeck(id, titleDraft ?? deck.title))) setTitleDraft(null); }}>
				<label htmlFor="deck-title">{t.deckName}</label><input id="deck-title" value={titleDraft ?? deck.title} onChange={(event) => setTitleDraft(event.target.value)} maxLength={100} required />
				<button className="editor__secondary" disabled={pending || !(titleDraft ?? deck.title).trim() || titleDraft === null}>{t.save}</button>
			</form>
			<div className="editor__section-title"><h2>{t.cardsTitle} <span>({cards.length})</span></h2>{cards.length > 0 && <Link className="editor__study" to={`/study?deck=${encodeURIComponent(id)}`}>{t.studyDeck}</Link>}</div>
			{cards.length === 0 ? <p className="editor__muted">{t.noCards}</p> : <ul className="editor__cards">{cards.map((card) => <li className="editor__card" key={card.id}><div><strong>{card.front}</strong><p>{card.back}</p></div><div className="editor__card-actions"><button type="button" aria-label={`${t.edit}: ${card.front}`} title={t.edit} onClick={() => editCard(card)}><AnimatedIcon name="edit" size={18} /></button><button type="button" aria-label={`${t.delete}: ${card.front}`} title={t.delete} onClick={() => { if (window.confirm(t.deleteCardConfirm)) void run(() => deckRepository.deleteCard(id, card.id)); }}><AnimatedIcon name="delete" size={18} /></button></div></li>)}</ul>}
			<form className="editor__panel editor__form" onSubmit={submitCard}><h2>{editing ? t.editCard : t.addCard}</h2><label htmlFor="card-front">{t.front}</label><textarea id="card-front" value={front} onChange={(event) => setFront(event.target.value)} maxLength={2000} required rows={2} /><label htmlFor="card-back">{t.back}</label><textarea id="card-back" value={back} onChange={(event) => setBack(event.target.value)} maxLength={2000} required rows={2} /><div className="editor__form-actions"><button className="editor__primary" disabled={pending || !front.trim() || !back.trim()}>{editing ? t.save : <><AnimatedIcon name="plus" size={18} />{t.addCard}</>}</button>{editing && <button className="editor__secondary" type="button" onClick={() => { setEditing(null); setFront(''); setBack(''); }}>{t.cancel}</button>}</div></form>
			{saveError && <p role="alert" className="editor__error">{t.saveError}</p>}
			<button type="button" className="editor__delete" disabled={pending} onClick={async () => { if (window.confirm(t.deleteDeckConfirm) && await run(() => deckRepository.deleteDeck(id))) navigate('/dashboard', { replace: true }); }}><AnimatedIcon name="delete" size={18} />{t.delete}</button>
		</main>
	);
}

export function DeckEditor() {
	const { id } = useParams();
	return !id ? <NewDeck /> : <ExistingDeck key={id} id={id} />;
}
