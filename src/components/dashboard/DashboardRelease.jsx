import { ArrowUpRight, X } from 'lucide-react';
import { useEffect } from 'react';
import { ReleaseCard } from '@/components/waxtree/ReleaseCard';

// The opened record under a dashboard string. It is the same ReleaseCard the
// genre/year results use — play, like, add to a playlist, Explore — with one
// difference: its synthetic node asks Explore to open in the foreground, which
// is what carries the person from the dashboard into digging mode.
export const DashboardRelease = ({ item, state, actions, onClose }) => {
  useEffect(() => { actions.fetchGenreYearReleaseDetails([item.id]); }, [actions, item.id]);
  const detail = actions.getGenreYearReleaseDetail(item.id);
  const discogsUrl = `https://www.discogs.com/release/${item.id}`;

  const body = (() => {
    if (!detail || detail.loading) {
      return (
        <div className="flex items-center gap-3 py-5 text-[13px] text-muted-foreground">
          <span className="block size-3.5 shrink-0 animate-spin rounded-full border-2 border-current border-t-transparent" />
          Loading {item.name}…
        </div>
      );
    }
    if (detail.err || !detail.tracks.length) {
      return (
        <div className="flex items-center gap-3 py-5 text-[13px] text-muted-foreground">
          Couldn&apos;t load the tracklist.
          <a href={discogsUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 rounded-sm font-medium text-primary underline-offset-4 hover:underline">Open on Discogs<ArrowUpRight aria-hidden="true" className="size-3" /></a>
        </div>
      );
    }
    const node = { id: null, name: detail.tracks[0].releaseArtistName || item.artist || item.label || 'Various', branchId: state.activeBranchId, foregroundExplore: true };
    return <ReleaseCard group={{ key: `gy-${item.id}`, tracks: detail.tracks }} node={node} isLabel={false} state={state} actions={actions} />;
  })();

  // The open record unfolds under its string like a sleeve pulled from the crate.
  return (
    <div className="relative mt-3 rounded-lg border border-border bg-card pl-5 pr-12 shadow-[0_10px_30px_-18px_rgba(18,38,27,.5)] animate-in fade-in slide-in-from-top-1 duration-200 motion-reduce:animate-none">
      <button type="button" onClick={onClose} aria-label="Close release" className="absolute right-2.5 top-2.5 z-10 flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground">
        <X aria-hidden="true" className="size-4" />
      </button>
      {body}
    </div>
  );
};
