import { Disc3 } from 'lucide-react';

// A release of a node still loading: what the Discogs listing already
// says about it (cover, title, year, label or artist), laid out like a
// ReleaseCard, with its tracklist as a placeholder until it arrives.
export const PendingReleaseCard = ({ release }) => {
  const details = [release.year, release.by].filter(Boolean).join(' · ');
  return (
    <article aria-busy="true" className="grid grid-cols-[64px_minmax(0,17rem)_minmax(0,1fr)] items-start gap-x-6 py-5 max-lg:grid-cols-[56px_minmax(0,1fr)] max-lg:gap-x-4 max-lg:gap-y-3">
      {release.thumbUrl
        ? <img className="size-16 rounded-[3px] object-cover opacity-80 ring-1 ring-black/5 max-lg:size-14" src={release.thumbUrl} alt="" loading="lazy" />
        : <div className="flex size-16 items-center justify-center rounded-[3px] bg-secondary text-muted-foreground ring-1 ring-border max-lg:size-14"><Disc3 aria-hidden="true" className="size-6" /></div>}
      <div className="min-w-0 pt-0.5">
        <h3 className="font-heading text-base font-bold leading-snug text-foreground/80">{release.title}</h3>
        {details && <p className="mt-0.5 truncate text-[13px] text-muted-foreground">{details}</p>}
      </div>
      <div aria-hidden="true" className="flex min-w-0 flex-col gap-3 pt-2 max-lg:col-span-2">
        <span className="h-3 w-2/3 animate-pulse rounded-full bg-foreground/10" />
        <span className="h-3 w-1/2 animate-pulse rounded-full bg-foreground/10" />
        <span className="h-3 w-3/5 animate-pulse rounded-full bg-foreground/10" />
      </div>
    </article>
  );
};
