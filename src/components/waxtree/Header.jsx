import { Menu, Moon, Sprout, Sun, Tag, User } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Search } from '@/components/waxtree/Search';
import { ViewSwitch } from '@/components/waxtree/ViewSwitch';
import { DONATE_URL } from '@/lib/donate';
import { signOut } from '@/lib/signOut';

export const Header = ({ state, session, actions, onMenuClick }) => {
  const username = session?.user?.user_metadata?.username || session?.user?.email?.split('@')[0] || 'Profile';
  // Total nodes across every branch, not search-bar use — see addNode's
  // own comment in waxTreeEngine.jsx for why.
  const level = actions.getLevelFromCount(state.nodes.length);
  const playlistCount = state.dasAscoltare.length + state.playlists.reduce((sum, playlist) => sum + playlist.tracks.length, 0);
  const avatar = actions.getAvatarUrl();

  return (
    <header className="flex h-14 shrink-0 items-center gap-4 border-b border-border bg-sidebar px-5 max-sm:gap-2 max-sm:px-2.5">
      <Button variant="outline" size="icon" title="Branches" aria-label="Branches" className="hidden h-auto shrink-0 rounded-md p-1.5 text-muted-foreground max-sm:flex" onClick={onMenuClick}>
        <Menu className="size-4" />
      </Button>
      {/* The wordmark is the Home button: it brings back the dashboard, which
          stays underneath the digging workspace the whole time. Wordmark
          only on desktop, like the auth screens. */}
      <button
        type="button"
        data-tour="home"
        onClick={actions.showDashboard}
        title="Home"
        aria-label="WaxTree home"
        aria-current={state.view === 'dashboard' ? 'page' : undefined}
        className="flex shrink-0 items-center gap-1.5 rounded-md outline-none transition-opacity hover:opacity-80 focus-visible:ring-2 focus-visible:ring-primary/50 max-sm:gap-1.5"
      >
        {/* On a phone the search needs the room, so the round mark stands in for the wordmark there. */}
        <img className="hidden size-8 object-contain max-sm:block" src="/logo.svg" alt="" />
        <span className="font-heading text-[22px] font-bold leading-none text-primary max-sm:hidden">Waxtree</span>
        <span className="self-start rounded-sm bg-accent px-1 py-px text-[11px] font-semibold leading-4 text-accent-foreground max-sm:hidden">beta</span>
      </button>
      <ViewSwitch state={state} actions={actions} />
      {/* Search needs real room to actually be usable — on mobile that
          means dropping everything else that isn't essential: the
          wordmark above, and Playlists/Level here (Playlists moves into
          the Profile menu below instead; Level was already summary-only
          gamification, not core nav, so it just goes). Confirmed live
          2026-08-28: with all of these still in the flex row, Search had
          so little room left that its actual text input was invisible —
          only the "Explore" mode pill showed. */}
      <Search state={state} actions={actions} />
      <div className="flex-1 max-sm:hidden" />
      <Button
        data-tour="playlists"
        variant="outline"
        className="h-auto gap-1.5 rounded-md px-2.5 py-1.5 text-[13px] font-medium max-sm:hidden"
        onClick={() => actions.mutateState(value => { value.playlistsModal = true; })}
      >
        <Tag aria-hidden="true" className="size-3.5" /> Playlists{playlistCount > 0 && <span className="tabular-nums text-muted-foreground">{playlistCount}</span>}
      </Button>
      <button type="button" title="Your digger level" onClick={() => actions.mutateState(value => { value.levelsModal = true; })} className="inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[13px] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground max-sm:hidden">
        <Sprout aria-hidden="true" className="size-3.5 text-primary" />{level.title}
      </button>
      <div className="relative">
        <Button variant="outline" size="icon" title="Profile" aria-label="Profile" className="h-auto rounded-md p-1.5 text-muted-foreground" onClick={event => { event.stopPropagation(); actions.mutateState(value => { value.profileOpen = !value.profileOpen; }); }}><User className="size-3.5" /></Button>
        {state.profileOpen && (
          <div data-tour="profile-menu" className="absolute right-0 top-[calc(100%+6px)] z-[500] min-w-[200px] overflow-hidden rounded-md border border-border bg-popover p-1 shadow-[var(--wt-shadow)]">
            <button
              type="button"
              onClick={() => actions.mutateState(value => { value.profileOpen = false; value.profileModal = true; })}
              className="mb-1 flex w-full items-center gap-2.5 rounded-lg border-b border-border px-3 py-2 text-left hover:bg-muted"
            >
              {avatar ? <img className="size-9 rounded-full object-cover" src={avatar} alt="" /> : <div className="flex size-9 items-center justify-center rounded-full bg-secondary font-bold text-primary">{username.slice(0, 2).toUpperCase()}</div>}
              <span className="text-xs font-semibold">{username}</span>
            </button>
            {/* Mobile-only — the header's own Playlists button is hidden
                below sm to leave Search room to breathe (see Header's
                own comment), so it needs a way in from here instead. */}
            <button type="button" onClick={() => actions.mutateState(value => { value.profileOpen = false; value.playlistsModal = true; })} className="hidden w-full rounded-lg px-3.5 py-2 text-left text-[13px] hover:bg-muted max-sm:block">Playlists{playlistCount > 0 && ` (${playlistCount})`}</button>
            {/* Mobile-only too: the header's Dashboard / Digging mode switch
                is hidden below sm for the same reason. */}
            {state.view === 'digging'
              ? <button type="button" onClick={() => { actions.mutateState(value => { value.profileOpen = false; }); actions.showDashboard(); }} className="hidden w-full rounded-lg px-3.5 py-2 text-left text-[13px] hover:bg-muted max-sm:block">Dashboard</button>
              : state.nodes.length > 0 && <button type="button" onClick={() => { actions.mutateState(value => { value.profileOpen = false; }); actions.showDigging(); }} className="hidden w-full rounded-lg px-3.5 py-2 text-left text-[13px] hover:bg-muted max-sm:block">Digging mode</button>}
            {[['Libraries', 'librariesModal'], ['Settings', 'settingsModal'], ['Likes', 'likesModal'], ['Follows', 'followsModal'], ['History', 'historyModal']].map(([label, key]) => (
              <button key={key} type="button" onClick={() => actions.mutateState(value => { value.profileOpen = false; value[key] = true; })} className="block w-full rounded-lg px-3.5 py-2 text-left text-[13px] hover:bg-muted">{label}</button>
            ))}
            <button type="button" onClick={() => actions.mutateState(value => { value.profileOpen = false; value.contactModal = true; })} className="block w-full rounded-lg px-3.5 py-2 text-left text-[13px] hover:bg-muted">Contact us</button>
            {DONATE_URL && <button type="button" onClick={() => actions.mutateState(value => { value.profileOpen = false; value.donateModal = true; })} className="block w-full rounded-lg px-3.5 py-2 text-left text-[13px] hover:bg-muted">Donate</button>}
            <div className="my-1 h-px bg-border" />
            <button
              type="button"
              onClick={() => signOut(actions)}
              className="block w-full rounded-lg px-3.5 py-2 text-left text-[13px] text-destructive hover:bg-muted"
            >
              Sign out
            </button>
          </div>
        )}
      </div>
      <Button variant="ghost" size="icon" aria-label={state.theme === 'dark' ? 'Light theme' : 'Dark theme'} className="rounded-md text-muted-foreground" onClick={() => actions.setTheme(state.theme === 'dark' ? 'light' : 'dark')}>
        {state.theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
      </Button>
    </header>
  );
};
