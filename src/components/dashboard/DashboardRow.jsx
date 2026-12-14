import { DashboardRelease } from '@/components/dashboard/DashboardRelease';
import { ReleaseTile } from '@/components/dashboard/ReleaseTile';
import { hScrollThin } from '@/lib/waxtreeUi';

const SKELETON_TILES = 6;

// One dashboard string: a title, a one-line reason, and a scroller of records.
export const DashboardRow = ({ row, first, openId, onOpen, onRetry, state, actions }) => {
  const openItem = row.items.find(item => item.id === openId);
  return (
    <section aria-label={row.title} data-tour={first ? 'dashboard-row' : undefined} className="mb-10">
      <div className="mb-4">
        <h2 className="font-heading text-xl font-bold leading-tight">{row.title}</h2>
        <p className="mt-0.5 truncate text-[13px] text-muted-foreground">{row.subtitle}</p>
      </div>
      {row.status === 'loading' && (
        <div className="flex gap-4 overflow-hidden" aria-busy="true">
          {Array.from({ length: SKELETON_TILES }, (_, index) => (
            <div key={index} className="w-40 shrink-0 max-sm:w-36">
              <div className="aspect-square animate-pulse rounded-[3px] bg-secondary" />
              <div className="mt-2.5 h-3.5 w-4/5 animate-pulse rounded-sm bg-secondary" />
              <div className="mt-1.5 h-3 w-3/5 animate-pulse rounded-sm bg-secondary" />
            </div>
          ))}
        </div>
      )}
      {row.status === 'error' && (
        <p className="flex items-center gap-3 text-[13px] text-muted-foreground">
          Discogs didn&apos;t respond for this one.
          <button type="button" onClick={onRetry} className="rounded-sm font-medium text-primary underline-offset-4 hover:underline">Try again</button>
        </p>
      )}
      {row.status === 'ready' && (
        <div className={`-mx-2 flex snap-x gap-4 px-2 pb-3 pt-1 ${hScrollThin}`}>
          {row.items.map(item => (
            <ReleaseTile key={item.id} item={item} active={item.id === openId} listened={state.alreadyListened.includes(`gy-${item.id}`)} onClick={() => onOpen(item.id === openId ? null : item.id)} />
          ))}
        </div>
      )}
      {openItem && <DashboardRelease key={openItem.id} item={openItem} state={state} actions={actions} onClose={() => onOpen(null)} />}
    </section>
  );
};
