import { Loader2 } from 'lucide-react';
import { PendingReleaseCard } from '@/components/waxtree/PendingReleaseCard';

const SHOWN = 8;

// The releases a node is still fetching, below the ones already in: the
// next few as placeholder cards (none when the page can't show them), then
// how far the load has got.
export const PendingReleases = ({ releases, remaining, total }) => {
  const hidden = releases.length - SHOWN;
  return (
    <section aria-label="Releases still loading">
      {releases.length > 0 && (
        <div className="divide-y divide-border border-t border-border">
          {releases.slice(0, SHOWN).map(release => <PendingReleaseCard key={release.key} release={release} />)}
        </div>
      )}
      <p className="mt-4 flex items-center justify-center gap-2 text-[13px] text-muted-foreground">
        <Loader2 aria-hidden="true" className="size-3.5 animate-spin" />
        Loading releases from Discogs · {Math.max(total - remaining, 0)} of {total}
        {hidden > 0 && <span> · {hidden} more after these</span>}
      </p>
    </section>
  );
};
