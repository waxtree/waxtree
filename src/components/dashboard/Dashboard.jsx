import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { DashboardRow } from '@/components/dashboard/DashboardRow';
import { FREQUENCY_PHRASE } from '@/lib/dashboardProfile';
import { ROLE_OPTIONS } from '@/lib/onboardingContent';
import { useDashboard } from '@/lib/useDashboard';
import { buttonSecondary } from '@/lib/waxtreeUi';

const depthBlurb = depth => {
  if (depth >= 0.85) return 'Deep cuts — the obvious neighbours of your favourites are left out.';
  if (depth >= 0.6) return "Going past your favourites' own circle, into what sounds like them.";
  if (depth >= 0.4) return 'A mix of close family and a little further out.';
  return 'The essentials and the close family of your favourites.';
};

// The Home view and the landing page after login: strings of suggested
// records built from the onboarding taste data. It stays mounted under the
// workspace — digging covers it (see CenterPanel).
export const Dashboard = ({ state, actions }) => {
  const { rows, building, loading, allFailed, empty, shuffle, retry, profile } = useDashboard(state, actions);
  // Which record is open, keyed by its string too, so the same release in two
  // strings can't open twice.
  const [open, setOpen] = useState(null);
  const role = ROLE_OPTIONS.find(option => option.value === state.onboarding.role)?.title;
  const hasGenres = state.onboarding.genres.length > 0;

  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <main className="min-w-0 overflow-y-auto px-8 pb-28 pt-7 max-sm:px-4 max-sm:pb-56">
      <header className="mb-9 flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-[13px] text-muted-foreground">{today}</p>
          <h1 className="mt-0.5 font-heading text-[34px] font-bold leading-[1.1] max-sm:text-2xl">Today&apos;s digs</h1>
          <p className="mt-2 max-w-[70ch] text-sm leading-6 text-muted-foreground">
            {role ? <><span className="font-medium text-foreground">{role}</span>, digging</> : 'Digging'} {FREQUENCY_PHRASE[profile.frequency]}. {depthBlurb(profile.depth)}
          </p>
        </div>
        {hasGenres && (
          <button type="button" onClick={shuffle} disabled={loading} className={buttonSecondary}>
            <RefreshCw aria-hidden="true" className={`size-3.5 ${loading ? 'animate-spin' : ''}`} /> Shuffle
          </button>
        )}
      </header>
      {!hasGenres && (
        <div className="flex flex-col items-center px-8 py-16 text-center">
          <img src="/auth/kit/leaf-new.png" alt="" className="h-14 w-auto opacity-80" />
          <h2 className="mt-4 font-heading text-xl font-bold">Nothing to suggest yet</h2>
          <p className="mt-2 max-w-[40ch] text-sm leading-6 text-muted-foreground">Pick a few genres in your taste profile and this page fills with records to dig.</p>
          <button type="button" className={`${buttonSecondary} mt-4`} onClick={actions.restartOnboarding}>Edit taste profile</button>
        </div>
      )}
      {hasGenres && building && <p className="py-12 text-center text-sm text-muted-foreground">Building today&apos;s page…</p>}
      {empty && (
        <div className="flex flex-col items-center px-8 py-14 text-center">
          <h2 className="font-heading text-xl font-bold">Nothing new to suggest right now</h2>
          <p className="mt-2 max-w-[48ch] text-sm leading-6 text-muted-foreground">Everything found this time is already in your collection, already heard, or too close to your favourites. Shuffle digs somewhere else.</p>
        </div>
      )}
      {allFailed && (
        <div className="flex flex-col items-center px-8 py-14 text-center">
          <img src="/auth/kit/leaf-new.png" alt="" className="h-12 w-auto opacity-70" />
          <h2 className="mt-4 font-heading text-xl font-bold">Discogs didn&apos;t respond</h2>
          <p className="mt-2 text-sm text-muted-foreground">Give it a moment and try again.</p>
          <button type="button" className={`${buttonSecondary} mt-4`} onClick={retry}>Try again</button>
        </div>
      )}
      {!allFailed && rows.map((row, rowIndex) => (
        <DashboardRow
          key={row.id}
          row={row}
          first={rowIndex === 0}
          openId={open?.rowId === row.id ? open.releaseId : null}
          onOpen={releaseId => setOpen(releaseId ? { rowId: row.id, releaseId } : null)}
          onRetry={retry}
          state={state}
          actions={actions}
        />
      ))}
    </main>
  );
};
