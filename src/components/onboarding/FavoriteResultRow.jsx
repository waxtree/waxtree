import { Check, Disc3, Plus } from 'lucide-react';

export const FavoriteResultRow = ({ thumb, title, source, detail, added, onAdd }) => (
  <button
    type="button"
    disabled={added}
    onClick={onAdd}
    className="flex w-full items-center gap-3 rounded-sm px-2.5 py-2 text-left transition-colors hover:bg-secondary disabled:cursor-default disabled:opacity-60 disabled:hover:bg-transparent"
  >
    {thumb
      ? <img className="size-9 shrink-0 rounded-[3px] object-cover" src={thumb} alt="" />
      : <span className="flex size-9 shrink-0 items-center justify-center rounded-[3px] bg-secondary text-muted-foreground" aria-hidden="true"><Disc3 className="size-4" /></span>}
    <span className="min-w-0 flex-1">
      <span className="flex items-center gap-2">
        <span className="truncate text-sm font-medium text-foreground">{title}</span>
        <span className="shrink-0 text-xs text-muted-foreground">{source}</span>
      </span>
      {detail && <span className="block truncate text-xs text-muted-foreground">{detail}</span>}
    </span>
    {added ? <Check className="size-4 shrink-0 text-primary" aria-label="Added" /> : <Plus className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />}
  </button>
);
