import { Check, Disc3 } from 'lucide-react';

// One suggested record: cover, title, artist, year · label. Opens the release
// (tracklist with play / like / playlist / explore) right under its string.
// The cover is treated like a sleeve: square corners, a soft drop, a 2px lift
// on hover; the open one gets a forest ring.
export const ReleaseTile = ({ item, active, listened, onClick }) => {
  const meta = [item.year, item.label].filter(Boolean).join(' · ');
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      title={`${item.artist ? `${item.artist}: ` : ''}${item.name}`}
      className={`group w-40 shrink-0 snap-start rounded-sm text-left transition-opacity max-sm:w-36 ${listened && !active ? 'opacity-60 hover:opacity-100' : ''}`}
    >
      <span className={`relative block aspect-square overflow-hidden rounded-[3px] bg-secondary shadow-[0_6px_16px_-8px_rgba(18,38,27,.55)] transition-[transform,box-shadow] duration-200 ease-out group-hover:-translate-y-0.5 group-hover:shadow-[0_10px_22px_-10px_rgba(18,38,27,.6)] motion-reduce:transition-none ${active ? 'ring-2 ring-primary ring-offset-2 ring-offset-background' : 'ring-1 ring-black/5'}`}>
        {item.thumb
          ? <img src={item.thumb} alt="" loading="lazy" className="size-full object-cover" />
          : <span className="flex size-full items-center justify-center text-muted-foreground"><Disc3 aria-hidden="true" className="size-8" /></span>}
        {listened && <span title="Heard" className="absolute right-1.5 top-1.5 flex size-5 items-center justify-center rounded-full bg-primary text-accent"><Check aria-label="Heard" className="size-3" strokeWidth={3} /></span>}
      </span>
      <span className="mt-2.5 block truncate text-sm font-medium leading-tight">{item.name}</span>
      {item.artist && <span className="mt-0.5 block truncate text-[13px] text-muted-foreground">{item.artist}</span>}
      {meta && <span className="mt-0.5 block truncate text-xs tabular-nums text-muted-foreground">{meta}</span>}
    </button>
  );
};
