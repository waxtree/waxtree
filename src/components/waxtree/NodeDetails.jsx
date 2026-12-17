import { ChevronLeft, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { useEffect } from 'react';
import { BandcampOnlyResults } from '@/components/waxtree/BandcampOnlyResults';
import { CorrelatedArtistChip } from '@/components/waxtree/CorrelatedArtistChip';
import { Filters } from '@/components/waxtree/Filters';
import { PendingReleases } from '@/components/waxtree/PendingReleases';
import { RelatedEntities } from '@/components/waxtree/RelatedEntities';
import { ReleaseCard } from '@/components/waxtree/ReleaseCard';
import { ReleaseSection } from '@/components/waxtree/ReleaseSection';
import { buttonSecondary } from '@/lib/waxtreeUi';

// Packs whole release groups onto each page, never splitting one across
// a page boundary — a naive flat-track slice (the previous approach)
// could cut a release in half right at the pageSize mark, so the SAME
// release showed twice: an incomplete tail on one page (missing
// whatever data — like the Hard Wax preview button — a track only gets
// once every track in its group has rendered together) and the rest on
// the next. Greedy bin-packing: keep adding groups to the current page
// while they fit within pageSize; once a group would push the running
// total over, start a fresh page with that group — unless the current
// page is still empty, in which case an oversized single group (more
// tracks alone than pageSize) still has to go somewhere on its own
// rather than looping forever trying to fit it.
const packGroupsIntoPages = (groups, pageSize) => {
  const pages = [];
  let current = [];
  let currentCount = 0;
  for (const group of groups) {
    const size = group.tracks.length;
    if (current.length && currentCount + size > pageSize) {
      pages.push(current);
      current = [];
      currentCount = 0;
    }
    current.push(group);
    currentCount += size;
  }
  if (current.length) pages.push(current);
  return pages.length ? pages : [[]];
};

export const NodeDetails = ({ node, data, isLabel, state, actions, page, setPage }) => {
  const bcOnly = actions.getBandcampOnly(node.id);
  const bandcampOnlyView = !!state.bandcampOnlyView[node.id];
  const filtered = actions.applyFilters(data.tracks || []);
  const hasFilter = state.filterTitle || state.filterFormat !== 'all' || state.filterSort !== 'default' || state.filterGenres.length > 0;
  const notOwned = filtered.filter(track => !actions.inDiscogsCollection(track));
  const ownedGroups = actions.groupTracksByRelease(filtered.filter(track => actions.inDiscogsCollection(track)));
  const groups = actions.groupTracksByRelease(notOwned);
  const listenedGroups = groups.filter(group => state.alreadyListened.includes(group.key));
  const listenedIds = new Set(listenedGroups.flatMap(group => group.tracks.flatMap(track => [track.id, ...(track.altIds || [])])));
  const browsable = notOwned.filter(track => !listenedIds.has(track.id));
  const pageSize = 50;
  const browsableGroups = actions.groupTracksByRelease(browsable);
  const pages = packGroupsIntoPages(browsableGroups, pageSize);
  const totalPages = pages.length;
  const safePage = Math.min(page, totalPages - 1);
  const visibleGroups = pages[safePage] || [];
  // While a node is still loading (data.partial), the releases not in yet
  // show as placeholders after the last page (not under a filter, which
  // they couldn't match yet), and every page says how far the load is.
  const pending = node.loading && data.partial ? data.pendingReleases || [] : [];
  const pendingCards = !hasFilter && safePage === totalPages - 1 ? pending : [];
  const genres = [...new Set((data.tracks || []).flatMap(track => track.genre ? track.genre.split(' · ') : []))].sort();

  useEffect(() => {
    const target = state.scrollToRelease;
    if (!target || target.nodeId !== node.id) return;
    const matches = track => track.id.split('-')[0] === String(target.releaseId)
      || (target.titleNorm && actions.normalizeStr(track.album || track.title) === target.titleNorm);
    const targetGroup = groups.find(group => group.tracks.some(matches));
    const targetPageIndex = targetGroup ? pages.findIndex(pageGroups => pageGroups.some(group => group.key === targetGroup.key)) : -1;
    if (targetPageIndex >= 0) setPage(targetPageIndex);
    actions.mutateState(value => { value.scrollToRelease = null; });
    if (targetGroup) setTimeout(() => {
      [...document.querySelectorAll('[data-release-key]')].find(element => element.dataset.releaseKey === targetGroup.key)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 80);
  }, [actions, groups, node.id, pages, setPage, state.scrollToRelease]);

  // One quiet status line beside the tabs: how many rows the filters leave,
  // and where the Bandcamp check stands (silence would read the same as
  // "still loading", "found nothing" and "failed").
  const bcStatus = {
    loading: 'Checking Bandcamp…',
    unresolved: 'No verified Bandcamp page',
    error: 'Bandcamp check failed',
  }[bcOnly.status] || (bcOnly.status === 'done' && bcOnly.releases.length === 0 ? 'All of Bandcamp is on Discogs' : '');
  const bcStatusDetail = bcOnly.status === 'unresolved' ? "Couldn't verify a Bandcamp page for this name" : bcOnly.status === 'error' ? bcOnly.err || undefined : undefined;
  const shownCount = !bandcampOnlyView && filtered.length !== (data.tracks || []).length ? `${filtered.length} shown` : '';
  const catalogStatus = [shownCount, bcStatus].filter(Boolean).join(' · ');

  return (
    <>
      {/* The name/image header (Content.jsx) already shows "Artist/Label ·
          N releases" right next to the name — this used to repeat that
          count a second time here (once plainly, once again
          inside its own pill), plus a year-range pill and a "Released
          on: .../Artists include: ..." box, all stacked before anything
          else in the page. Per explicit request, all of that is gone now:
          highlights.artistStr/labelStr IS that "Released on:"/"Artists
          include:" text (confirmed against waxTreeEngine.jsx — there's no
          separate summary line hiding in there), and highlights.curiosity
          never actually gets set by the real fetchArtistData/fetchLabelData
          (only a hardcoded DEMO_NODES fallback used it), so there was
          nothing worth preserving from this block. */}
      {!isLabel && data.correlatedArtists?.length > 0 && (
        <section aria-label="Related artists" className="mb-5">
          <h2 className="mb-2 text-[13px] font-medium text-muted-foreground">Related artists</h2>
          <div className="flex flex-wrap gap-1.5">{data.correlatedArtists.map(name => <CorrelatedArtistChip key={name} name={name} node={node} actions={actions} />)}</div>
        </section>
      )}
      <RelatedEntities node={node} data={data} isLabel={isLabel} actions={actions} />
      {data.bio && (
        <div className="mb-8 max-w-[68ch]">
          <p className={`text-sm leading-6 text-foreground/80 ${state.bioOpen[node.id] ? '' : 'line-clamp-4'}`}>{data.bio}</p>
          <button type="button" onClick={() => actions.mutateState(value => { value.bioOpen[node.id] = !value.bioOpen[node.id]; })} className="mt-1.5 rounded-sm text-[13px] font-medium text-primary underline-offset-4 hover:underline">{state.bioOpen[node.id] ? 'Show less' : 'Read more'}</button>
        </div>
      )}
      {data.tracks?.length > 0 && (
        <>
          <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border">
            <div role="tablist" aria-label="Catalog" className="-mb-px flex flex-wrap items-end gap-5">
              <button
                type="button"
                role="tab"
                aria-selected={!bandcampOnlyView}
                onClick={() => actions.mutateState(value => { value.bandcampOnlyView[node.id] = false; })}
                className={`border-b-2 pb-2.5 text-sm font-medium transition-colors ${!bandcampOnlyView ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
              >
                {isLabel ? 'Releases' : 'Tracks'} <span className="ml-1 tabular-nums text-muted-foreground">{data.trackCount}</span>
              </button>
              {bcOnly.status === 'done' && bcOnly.releases.length > 0 && (
                <button
                  type="button"
                  role="tab"
                  aria-selected={bandcampOnlyView}
                  onClick={() => actions.mutateState(value => { value.bandcampOnlyView[node.id] = true; })}
                  className={`border-b-2 pb-2.5 text-sm font-medium transition-colors ${bandcampOnlyView ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
                >
                  Only on Bandcamp <span className="ml-1 tabular-nums text-muted-foreground">{bcOnly.releases.length}</span>
                </button>
              )}
            </div>
            <div className="flex items-center gap-4 pb-2">
              {catalogStatus && <span className="text-xs text-muted-foreground" title={bcStatusDetail}>{catalogStatus}</span>}
              {!bandcampOnlyView && (
                <button
                  type="button"
                  aria-expanded={!!state.filterOpen}
                  onClick={() => actions.mutateState(value => { value.filterOpen = !value.filterOpen; })}
                  className={`inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[13px] font-medium transition-colors ${state.filterOpen || hasFilter ? 'bg-secondary text-foreground' : 'text-muted-foreground hover:bg-secondary hover:text-foreground'}`}
                >
                  <SlidersHorizontal aria-hidden="true" className="size-3.5" />
                  Filter
                  {hasFilter && <span aria-label="active" className="size-1.5 rounded-full bg-primary" />}
                </button>
              )}
            </div>
          </div>
          {bandcampOnlyView ? (
            <BandcampOnlyResults node={node} isLabel={isLabel} state={state} actions={actions} />
          ) : (
            <>
              {state.filterOpen && <Filters state={state} genres={genres} resultCount={filtered.length} actions={actions} onResetPage={() => setPage(0)} />}
              <div className="divide-y divide-border">
                {visibleGroups.length ? visibleGroups.map(group => <ReleaseCard key={group.key} group={group} node={node} isLabel={isLabel} state={state} actions={actions} />) : !pendingCards.length && <p className="py-10 text-center text-sm text-muted-foreground">{data.partial ? 'Loading releases…' : 'Nothing matches these filters.'}</p>}
              </div>
              {pending.length > 0 && <PendingReleases releases={pendingCards} remaining={pending.length} total={data.releaseCount || pending.length} />}
              {totalPages > 1 && (
                <div className="mt-6 flex items-center justify-center gap-3">
                  <button type="button" disabled={safePage === 0} onClick={() => setPage(value => value - 1)} className={buttonSecondary}><ChevronLeft aria-hidden="true" className="size-3.5" />Previous</button>
                  <span className="text-[13px] tabular-nums text-muted-foreground">Page {safePage + 1} of {totalPages}</span>
                  <button type="button" disabled={safePage >= totalPages - 1} onClick={() => setPage(value => value + 1)} className={buttonSecondary}>Next<ChevronRight aria-hidden="true" className="size-3.5" /></button>
                </div>
              )}
            </>
          )}
        </>
      )}
      <ReleaseSection title="In your collection" groups={ownedGroups} node={node} isLabel={isLabel} state={state} actions={actions} />
      <ReleaseSection title="Already listened" groups={listenedGroups} node={node} isLabel={isLabel} state={state} actions={actions} />
    </>
  );
};
