import { Link } from 'react-router-dom';
import { Globe, Code2, BookOpen } from 'lucide-react';
import type { LibraryDeck } from '../../data/library';
import { AnimatedIcon } from '../AnimatedIcon/AnimatedIcon';
import { useText } from '../../store/i18n';
import './_deckCard.scss';

export function DeckCard({ deck }: { deck: LibraryDeck }) {
	const t = useText();
	const percent = deck.count ? Math.round(deck.started / deck.count * 100) : 0;
	return <article className="deck-card" data-source={deck.source}>
		<header><span className="deck-card__icon" aria-hidden="true">{deck.source === 'custom' ? <BookOpen /> : deck.mode === 'lang' ? <Globe /> : <Code2 />}</span>
			<span>{deck.source === 'builtin' ? t.readyDecks : t.myDecks} · {deck.level || t.levelUnset}</span>
		</header>
		<h3>{deck.title}</h3>
		<p>{deck.count} {t.uniqueCards}</p>
		<label>{t.startedCards} · {deck.started}/{deck.count}<progress value={percent} max={100} /></label>
		<p>{t.reviewTasks} · {deck.due}</p>
		<footer>
			{deck.count > 0 && <Link className="deck-card__start" to={'/study?deck=' + encodeURIComponent(deck.id)}>{deck.started ? t.continueDeck : t.startDeck}<AnimatedIcon name="chevron" size={18} /></Link>}
			<Link to={'/decks/' + encodeURIComponent(deck.id)}>{deck.source === 'builtin' ? t.viewDeck : t.editDeck}<AnimatedIcon name={deck.source === 'builtin' ? 'book' : 'edit'} size={18} /></Link>
		</footer>
	</article>;
}
