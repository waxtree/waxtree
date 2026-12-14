import { Check, ChevronRight, Plus } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ArtistIcon } from '@/components/waxtree/icons/ArtistIcon';
import { BandcampNode } from '@/components/waxtree/BandcampNode';
import { GenreList } from '@/components/waxtree/GenreList';
import { GenreYearResults } from '@/components/waxtree/GenreYearResults';
import { LabelIcon } from '@/components/waxtree/icons/LabelIcon';
import { NodeDetails } from '@/components/waxtree/NodeDetails';
import { PlantLoader } from '@/components/waxtree/PlantLoader';
import { buttonSecondary } from '@/lib/waxtreeUi';

export const Content = ({ state, actions }) => {
  const node = actions.getNode(state.selectedId);
  const [page, setPage] = useState(0);
  useEffect(() => { setPage(0); }, [node?.id]);
  const isBcNode = node?.type === 'bcArtist' || node?.type === 'bcLabel';
  useEffect(() => { if (node?.type === 'artist' || node?.type === 'label') { if (node?.loaded && node.data) void actions.fetchBandcamp(node.id, node.data.name || node.name); } }, [actions, node?.data, node?.id, node?.loaded, node?.name, node?.type]);
  useEffect(() => { if ((node?.type === 'artist' || node?.type === 'label') && node?.loaded && node.data) void actions.fetchBandcampOnly(node.id); }, [actions, node?.data, node?.id, node?.loaded, node?.type]);

  if (node?.type === 'genreYear') {
    return <GenreYearResults node={node} state={state} actions={actions} />;
  }
  if (isBcNode) {
    return <BandcampNode node={node} state={state} actions={actions} />;
  }

  if (!node) {
    return (
      <main className="flex items-center justify-center overflow-y-auto p-8 text-center">
        <div className="max-w-[34ch]">
          <img src="/auth/kit/leaf-new.png" alt="" className="mx-auto h-16 w-auto opacity-80" />
          <h2 className="mt-4 font-heading text-xl font-bold">Nothing open yet</h2>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">Search an artist or a label, or pick one from your branches on the left. Every name you open grows the tree.</p>
        </div>
      </main>
    );
  }

  const chain = actions.ancestry(node.id);
  const data = node.data;
  const isLabel = node.type === 'label';
  const followed = state.follows.some(item => item.discogs_id === node.discogsId && item.type === node.type);
  // Genre focus is computed client-side from every loaded release's tags.
  const genreFocus = data ? actions.getGenreFocus(data.tracks) : null;
  const genreFocusPrimary = genreFocus?.slice(0, 2) || [];
  const genreFocusSecondary = genreFocus?.slice(2) || [];

  return (
    <main className="min-w-0 overflow-y-auto px-8 pb-28 pt-6 max-sm:px-4 max-sm:pb-56">
      {chain.length > 1 && (
        <nav aria-label="Path" className="mb-4 flex flex-wrap items-center gap-1 text-[13px] text-muted-foreground">
          {chain.map((item, index) => (
            <span key={item.id} className="flex items-center gap-1">
              {index > 0 && <ChevronRight aria-hidden="true" className="size-3.5 text-muted-foreground/60" />}
              <button
                type="button"
                onClick={() => actions.selectNode(item.id)}
                aria-current={index === chain.length - 1 ? 'page' : undefined}
                className={`rounded-sm transition-colors ${index === chain.length - 1 ? 'font-medium text-foreground' : 'hover:text-foreground'}`}
              >
                {item.name}
              </button>
            </span>
          ))}
        </nav>
      )}
      <header data-tour="node-header" className="mb-7 flex items-end gap-5 max-sm:items-start max-sm:gap-3.5">
        {data?.imageUrl
          ? <img className="size-24 shrink-0 rounded-md object-cover shadow-[0_6px_18px_-8px_rgba(18,38,27,.45)] ring-1 ring-border max-sm:size-16" src={data.imageUrl} alt={node.name} />
          : <div className="flex size-24 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground ring-1 ring-border max-sm:size-16">{isLabel ? <LabelIcon className="size-9" /> : <ArtistIcon className="size-9" />}</div>}
        <div className="min-w-0 flex-1">
          {data && <p className="text-[13px] text-muted-foreground">{isLabel ? 'Label' : 'Artist'} · {data.trackCount} releases</p>}
          <h1 className="mt-0.5 truncate font-heading text-[34px] font-bold leading-[1.1] max-sm:text-2xl">{node.name}</h1>
          {genreFocus && (
            // What this act is known for, from its own loaded catalog: the
            // top two as the headline, the rest after a plain "also".
            <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
              <GenreList genres={genreFocusPrimary.map(({ genre }) => genre)} actions={actions} className="font-medium" />
              {genreFocusSecondary.length > 0 && (
                <>
                  <span className="text-muted-foreground">also</span>
                  <GenreList genres={genreFocusSecondary.map(({ genre }) => genre)} actions={actions} muted />
                </>
              )}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => actions.toggleFollow(node)}
          aria-pressed={followed}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${followed ? 'bg-primary text-primary-foreground hover:bg-primary/90' : 'border border-border bg-card text-foreground hover:bg-secondary'}`}
        >
          {followed ? <Check aria-hidden="true" className="size-3.5" /> : <Plus aria-hidden="true" className="size-3.5" />}
          {followed ? 'Following' : 'Follow'}
        </button>
      </header>
      {/* An artist/label with a genuinely large catalog (100+ releases) can
          take several minutes on its FIRST ever load — every release needs
          its own Discogs call, deliberately throttled to protect the
          shared, no-personal-token proxy every user without their own
          Discogs account goes through (see rqSharedN/rqSharedW in
          waxTreeEngine.jsx — tuned after a real rate-limit outage,
          2026-07-16, not something to raise casually). Reported live
          2026-09-17 as "stuck" loading DJ Minx (106 releases) — it wasn't
          stuck, just slow, and the bare "Loading…" gave no hint why. A
          second visit by anyone is fast again (discogs_node_cache — the
          shared cross-user cache), so this only ever bites the first
          person to open a given prolific act. */}
      {node.loading && <PlantLoader label="Loading… a big catalog can take a few minutes the first time it's opened" />}
      {node.error && (
        <div className="flex flex-col items-center gap-3 px-8 py-14 text-center">
          <img src="/auth/kit/leaf-new.png" alt="" className="h-12 w-auto opacity-70" />
          <p className="max-w-[44ch] text-sm font-medium">{node.error}</p>
          <button type="button" className={buttonSecondary} onClick={() => actions.retryNode(node.id)}>Try again</button>
        </div>
      )}
      {data && !node.loading && !node.error && <NodeDetails node={node} data={data} isLabel={isLabel} state={state} actions={actions} page={page} setPage={setPage} />}
    </main>
  );
};
