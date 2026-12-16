import { ArrowUpRight, Check, ChevronDown, Disc3 } from 'lucide-react';
import { useState } from 'react';
import { GenreList } from '@/components/waxtree/GenreList';
import { StoreButton } from '@/components/waxtree/StoreButton';
import { TrackRow } from '@/components/waxtree/TrackRow';
import { useDismiss } from '@/lib/useDismiss';
import { pillLinkNeutral } from '@/lib/waxtreeUi';

// The release's way deeper: its label (highlighted when it's the obvious next
// step) or one of its artists. Same shape as every other secondary button.
const exploreBase = 'inline-flex items-center gap-1.5 rounded-md border bg-card px-3 py-1.5 text-[13px] font-medium transition-colors';
const exploreHighlighted = 'border-primary/40 text-primary hover:bg-primary/[.07]';
const exploreDefault = 'border-border text-foreground hover:bg-secondary';

export const ReleaseCard = ({ group, node, isLabel, state, actions }) => {
  const tracks = group.tracks;
  const first = tracks[0];
  const [openPlaylist, setOpenPlaylist] = useState(null);
  const [exploreOpen, setExploreOpen] = useState(false);
  const exploreRef = useDismiss(exploreOpen, () => setExploreOpen(false));
  const allPlayed = tracks.length > 0 && tracks.every(track => state.listens[track.id]?.badged);
  const listened = state.alreadyListened.includes(group.key);
  let primaryArtist = null;
  let variousArtists = false;
  if (isLabel) {
    const counts = tracks.reduce((result, track) => {
      if (track.label) result.set(track.label, (result.get(track.label) || 0) + 1);
      return result;
    }, new Map());
    const ranked = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    if (ranked.length === 1 || ranked[0]?.[1] / tracks.length > 0.5) primaryArtist = ranked[0]?.[0] || null;
    else if (ranked.length > 1) variousArtists = true;
  }
  const yearLabel = [first.year, isLabel ? (variousArtists ? 'Various Artists' : primaryArtist) : first.label].filter(Boolean).join(' · ');
  const genres = first.genre ? first.genre.split(' · ') : [];
  const explore = [];
  if (first.label && !first.fromLabel) explore.push({ label: `Explore label: ${first.label}`, type: 'label', id: first.labelId, name: first.label, highlighted: true });
  tracks.forEach(track => {
    const credits = track.trackArtists?.length ? track.trackArtists : track.exploreName ? [{ id: track.exploreId, name: track.exploreName }] : [];
    credits.forEach(credit => { if (credit.name && !explore.some(item => item.id === credit.id && item.name === credit.name)) explore.push({ label: `${track.exploreLabel || 'Explore'}: ${credit.name}`, type: 'artist', id: credit.id, name: credit.name, highlighted: !!track.fromLabel }); });
  });
  const baseCounts = tracks.reduce((result, track) => {
    const key = actions.baseTitleKey(track.title);
    result.set(key, (result.get(key) || 0) + 1);
    return result;
  }, new Map());
  tracks.forEach(track => {
    const candidate = actions.extractRemixCandidate(track.title, baseCounts.get(actions.baseTitleKey(track.title)) > 1);
    const resolved = candidate ? actions.getResolvedRemixArtist(candidate) : null;
    if (resolved && !explore.some(item => item.type === 'artist' && item.id === resolved.id)) explore.push({ label: `Explore remix artist: ${resolved.name}`, type: 'artist', id: resolved.id, name: resolved.name });
  });
  const releaseTitle = first.album || first.title;
  const digitalOnly = tracks.some(track => track.digital) && !tracks.some(track => track.hasVinyl);
  // Same artist-vs-label field swap StoreButton already relies on below —
  // on a label node, first.label actually holds the (repurposed) artist
  // name, see buildTrackEntries's own comment on trueLabelId. But
  // first.label is only ever ONE track's credit — for a various-artists
  // compilation (variousArtists above, already computed for the "·
  // Various Artists" subtitle) it's just whichever artist happened to be
  // first, not remotely the release's real identity. Confirmed live
  // 2026-09-04: Hard Wax's own listing for Fides' "X6" compilation
  // credits it to literally "Various Artists" — searching for it (which
  // still worked, since track titles are enough to land on the right
  // page) then comparing that against "Fireground" (X6's first track's
  // own artist) failed the artist check outright, silently killing the
  // Hard Wax comment AND audio-preview fallback for every track on
  // every various-artists release on this label, not just a mismatched
  // one — same bug would hit getBeatportDirect/getBandcampDirect below.
  const releaseArtist = isLabel ? (variousArtists ? 'Various Artists' : first.label) : node.name;
  const releaseLabel = isLabel ? node.name : first.label;
  const hardwax = actions.getHardwaxComment(releaseArtist, releaseTitle, first.catno);
  const beatportDirect = actions.getBeatportDirect(releaseArtist, releaseLabel, releaseTitle);
  // findBcMatch is cheap (already-fetched bulk catalog for THIS artist
  // node, just a local scan) but only ever covers that one artist's own
  // Bandcamp page — getBandcampDirect is the fallback for a release
  // that's actually hosted elsewhere (a co-artist's page, or the label's),
  // same gap getBeatportDirect exists to close for Beatport.
  const bandcampDirect = actions.findBcMatch(node.id, releaseTitle) || tracks.map(track => actions.findBcMatch(node.id, track.title)).find(Boolean) || actions.getBandcampDirect(releaseArtist, releaseLabel, releaseTitle);

  const exploreItem = item => {
    // From the dashboard (foregroundExplore) Explore must open the node and switch to digging;
    // everywhere else it adds quietly in the background and the person stays on the page.
    if (item.id) actions.addNode(item.type, item.id, item.name, node.id, node.branchId, { background: !node.foregroundExplore });
    else { actions.mutateState(value => { value.q = item.name; }); actions.doSearch(); }
    setExploreOpen(false);
  };

  const highlightedExplore = explore.some(item => item.highlighted);

  return (
    <article data-release-key={group.key} className="group/release grid grid-cols-[64px_minmax(0,17rem)_minmax(0,1fr)] items-start gap-x-6 py-5 max-lg:grid-cols-[56px_minmax(0,1fr)] max-lg:gap-x-4 max-lg:gap-y-3">
      <div className="flex flex-col items-center gap-2">
        {first.thumbUrl
          ? <img className="size-16 rounded-[3px] object-cover shadow-[0_4px_12px_-6px_rgba(18,38,27,.5)] ring-1 ring-black/5 max-lg:size-14" src={first.thumbUrl} alt="" loading="lazy" />
          : <div className="flex size-16 items-center justify-center rounded-[3px] bg-secondary text-muted-foreground ring-1 ring-border max-lg:size-14"><Disc3 aria-hidden="true" className="size-6" /></div>}
        {(listened || allPlayed) && (
          <button
            type="button"
            title={listened ? 'Move back to the catalog' : 'Move to Already listened'}
            aria-pressed={listened}
            onClick={() => actions.mutateState(value => { value.alreadyListened = listened ? value.alreadyListened.filter(key => key !== group.key) : [...value.alreadyListened, group.key]; })}
            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium transition-colors ${listened ? 'bg-primary text-primary-foreground hover:bg-primary/90' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'}`}
          >
            <Check aria-hidden="true" className="size-3" />
            Heard
          </button>
        )}
      </div>
      <div className="min-w-0 pt-0.5">
        <h3 className="font-heading text-base font-bold leading-snug">{releaseTitle}</h3>
        {yearLabel && <p className="mt-0.5 truncate text-[13px] text-muted-foreground">{yearLabel}</p>}
        {genres.length > 0 && <GenreList genres={genres} actions={actions} className="mt-2" />}
        {hardwax && (
          <p className="mt-2.5 text-[13px] italic leading-5 text-foreground/75">
            “{hardwax.comment}” <a href={hardwax.url} target="_blank" rel="noreferrer" className="whitespace-nowrap rounded-sm not-italic text-muted-foreground underline-offset-4 hover:text-foreground hover:underline">Hard Wax</a>
          </p>
        )}
        <div className="mt-3.5 flex flex-wrap items-center gap-x-4 gap-y-2.5">
          {explore.length > 0 && (
            <div data-tour="release-explore">
              {explore.length === 1 && <button type="button" onClick={() => exploreItem(explore[0])} className={`${exploreBase} max-w-full ${explore[0].highlighted ? exploreHighlighted : exploreDefault}`}><span className="truncate">{explore[0].label}</span></button>}
              {explore.length > 1 && (
                <div ref={exploreRef} className="relative">
                  <button type="button" aria-expanded={exploreOpen} onClick={() => setExploreOpen(value => !value)} className={`${exploreBase} ${highlightedExplore ? exploreHighlighted : exploreDefault}`}>
                    Explore <ChevronDown aria-hidden="true" className={`size-3.5 transition-transform ${exploreOpen ? 'rotate-180' : ''}`} />
                  </button>
                  {exploreOpen && (
                    <div className="absolute left-0 top-[calc(100%+6px)] z-50 min-w-[220px] overflow-hidden rounded-md border border-border bg-popover p-1 shadow-[var(--wt-shadow)]">
                      {explore.map(item => <button key={`${item.type}-${item.id}-${item.name}`} type="button" onClick={() => exploreItem(item)} className="block w-full rounded-sm px-2.5 py-2 text-left text-[13px] hover:bg-secondary">{item.label}</button>)}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
          <div className="flex flex-wrap items-center gap-1.5">
            <StoreButton source="bc" directUrl={bandcampDirect} artistProfileUrl={actions.getBandcampArtistUrl(node.id)} releaseTitle={releaseTitle} artist={releaseArtist} label={releaseLabel} isLabel={isLabel} actions={actions} />
            <StoreButton source="bp" directUrl={beatportDirect} releaseTitle={releaseTitle} artist={releaseArtist} label={releaseLabel} isLabel={isLabel} actions={actions} />
            {first.discogsUrl && !digitalOnly && <a href={first.discogsUrl} target="_blank" rel="noreferrer" className={pillLinkNeutral}>Discogs<ArrowUpRight aria-hidden="true" className="size-3" /></a>}
          </div>
        </div>
      </div>
      <ol className="flex min-w-0 flex-col max-lg:col-span-2">
        {tracks.map((track, trackIndex) => (
          <TrackRow key={track.id} track={track} node={node} isLabel={isLabel} primaryArtist={primaryArtist} state={state} actions={actions} playlistOpen={openPlaylist === track.id} setPlaylistOpen={open => setOpenPlaylist(open ? track.id : null)} hardwaxUrl={hardwax?.url} releaseArtist={releaseArtist} releaseTitle={releaseTitle} releaseLabel={releaseLabel} catno={first.catno} trackIndex={trackIndex} releaseTrackCount={tracks.length} />
        ))}
      </ol>
    </article>
  );
};
