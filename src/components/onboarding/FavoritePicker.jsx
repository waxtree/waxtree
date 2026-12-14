import { Search, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FavoriteResultRow } from '@/components/onboarding/FavoriteResultRow';
import { bandcampFavorite, discogsFavorite, favoriteKey, hasFavorite } from '@/lib/favorites';

const SEARCH_DEBOUNCE_MS = 300;
const RELATED_DEBOUNCE_MS = 500;
const MAX_BANDCAMP_ROWS = 3;
const EMPTY_RESULTS = { discogs: [], bandcamp: [], discogsFailed: false };

// One search box over Discogs AND Bandcamp (for acts/labels Discogs doesn't
// list), the picks as removable chips, and "more like your picks" below.
// Used by both onboarding cards and the profile, so it sticks to the shadcn
// tokens only and works in either theme.
export const FavoritePicker = ({ kind, items, artistFavs, labelFavs, actions, onAdd, onRemove }) => {
  const noun = kind === 'label' ? 'label' : 'artist';
  const article = kind === 'label' ? 'a' : 'an';
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(EMPTY_RESULTS);
  const [searching, setSearching] = useState(false);
  const [related, setRelated] = useState([]);
  const [resolving, setResolving] = useState('');
  const searchSeq = useRef(0);
  // Related picks are derived from BOTH lists, so either changing — even
  // swapping one pick for another — has to refresh them.
  const picksSignature = [...artistFavs, ...labelFavs].map(favoriteKey).join('|');

  useEffect(() => {
    const text = query.trim();
    const seq = ++searchSeq.current;
    if (!text) {
      setResults(EMPTY_RESULTS);
      setSearching(false);
      return undefined;
    }
    setSearching(true);
    const timer = setTimeout(async () => {
      const found = await actions.searchFavoriteCandidates(text, kind);
      if (seq !== searchSeq.current) return;
      setResults(found);
      setSearching(false);
    }, SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [query, kind, actions]);

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      actions.getRelatedFavorites(kind, artistFavs, labelFavs)
        .then(names => { if (active) setRelated(names); })
        .catch(() => {});
    }, RELATED_DEBOUNCE_MS);
    return () => { active = false; clearTimeout(timer); };
  }, [kind, picksSignature, actions]);

  const add = favorite => {
    onAdd(favorite);
    setQuery('');
  };

  // A suggestion is only a name: resolve it to a real Discogs pick, or fall
  // back to dropping it in the search box so the person can choose.
  const addRelated = async name => {
    setResolving(name);
    const found = await actions.resolveFavoriteByName(name, kind);
    setResolving('');
    if (found) onAdd(discogsFavorite(found));
    else setQuery(name);
  };

  const hasResults = results.discogs.length > 0 || results.bandcamp.length > 0;
  // Discogs answered but had nothing, while Bandcamp did — say so, so the Bandcamp rows read as the fallback.
  const discogsHasNothing = results.discogs.length === 0 && !results.discogsFailed && results.bandcamp.length > 0;
  const showPanel = query.trim() !== '';

  return (
    <div>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <input
          value={query}
          onChange={event => setQuery(event.target.value)}
          onKeyDown={event => { if (event.key === 'Escape') setQuery(''); }}
          aria-label={`Search for ${article} ${noun}`}
          placeholder={`Search for ${article} ${noun}…`}
          className="w-full rounded-md border border-border bg-card py-2.5 pl-10 pr-3 text-[15px] text-foreground outline-none transition placeholder:text-muted-foreground focus:border-primary focus:shadow-[0_0_0_3px_color-mix(in_srgb,var(--primary)_14%,transparent)]"
        />
        {showPanel && (
          <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-20 max-h-80 overflow-y-auto rounded-md border border-border bg-popover p-1 shadow-[0_10px_30px_-10px_rgba(18,38,27,.3)]">
            {results.discogs.length > 0 && <span className="block px-2.5 pb-1 pt-2 text-xs font-medium text-muted-foreground">On Discogs</span>}
            {results.discogs.slice(0, 5).map(result => (
              <FavoriteResultRow
                key={`d${result.id}`}
                thumb={result.thumb}
                title={result.title}
                source="Discogs"
                added={hasFavorite(items, discogsFavorite(result))}
                onAdd={() => add(discogsFavorite(result))}
              />
            ))}
            {results.discogsFailed && <p className="px-2.5 py-2 text-xs text-destructive">Discogs didn't respond — try again in a moment.</p>}
            {/* Bandcamp is the supplement for acts Discogs doesn't list — always below Discogs, and kept short. */}
            {discogsHasNothing && <p className="px-2.5 py-2 text-xs text-muted-foreground">Nothing on Discogs for this search.</p>}
            {results.bandcamp.length > 0 && <span className="block px-2.5 pb-1 pt-2 text-xs font-medium text-muted-foreground">Also on Bandcamp</span>}
            {results.bandcamp.slice(0, MAX_BANDCAMP_ROWS).map(result => (
              <FavoriteResultRow
                key={result.id}
                thumb={result.thumb}
                title={result.title}
                source="Bandcamp"
                detail={[result.location, result.genre].filter(Boolean).join(' · ')}
                added={hasFavorite(items, bandcampFavorite(result))}
                onAdd={() => add(bandcampFavorite(result))}
              />
            ))}
            {!hasResults && !results.discogsFailed && <p className="px-3 py-3 text-xs text-muted-foreground">{searching ? 'Searching…' : `No ${noun} found for "${query.trim()}".`}</p>}
            {hasResults && searching && <p className="px-2.5 py-2 text-xs text-muted-foreground">Still searching…</p>}
          </div>
        )}
      </div>

      {items.length > 0 && (
        <ul className="mt-4 flex flex-wrap gap-1.5" aria-label={`Your favourite ${noun}s`}>
          {items.map(item => (
            <li key={favoriteKey(item)} className="flex items-center gap-1.5 rounded-md border border-primary/30 bg-card py-1 pl-2.5 pr-1 text-sm font-medium text-foreground">
              {item.name}
              {item.source === 'bandcamp' && <span className="text-xs font-normal text-muted-foreground">Bandcamp</span>}
              <button type="button" onClick={() => onRemove(item)} aria-label={`Remove ${item.name}`} className="flex size-6 items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
                <X className="size-3" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {related.length > 0 && (
        <div className="mt-8">
          <h2 className="mb-2.5 text-[13px] font-medium text-muted-foreground">Related to your picks</h2>
          <div className="flex flex-wrap gap-2">
            {related.map(name => (
              <button
                key={name}
                type="button"
                disabled={resolving === name}
                onClick={() => addRelated(name)}
                className="rounded-md border border-dashed border-border px-2.5 py-1 text-[13px] text-foreground/80 transition-colors hover:border-primary/50 hover:bg-card hover:text-foreground disabled:opacity-50"
              >
                + {name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
