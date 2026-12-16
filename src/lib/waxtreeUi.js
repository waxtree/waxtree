// Shared className strings for the handful of places a full shadcn <Button>
// doesn't fit (dense inline controls, modal-internal actions) but still use
// shadcn's own color tokens for consistency with the rest of the app.
export const buttonSecondary = 'inline-flex items-center justify-center gap-1.5 rounded-md border border-border bg-card px-3 py-1.5 text-[13px] font-medium text-foreground transition-colors hover:bg-secondary disabled:pointer-events-none disabled:opacity-40';
export const buttonPrimary = 'inline-flex items-center justify-center gap-1.5 rounded-md bg-primary px-3.5 py-1.5 text-[13px] font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:pointer-events-none disabled:opacity-40';
// Digging view controls (redesign, Dec 2026). chipLink: a name you can open
// (related artists, aliases, sublabels). textLinkBase: a plain outbound link
// with no box at all; add the colour at the call site (textLink = muted).
export const chipLink = 'inline-flex items-center gap-1.5 rounded-md border border-border bg-card px-2.5 py-1 text-[13px] text-foreground transition-colors hover:border-primary/40 hover:bg-secondary disabled:opacity-50';
export const textLinkBase = 'inline-flex items-center gap-0.5 rounded-sm text-[13px] underline-offset-4 transition-colors hover:text-foreground hover:underline disabled:opacity-50';
export const textLink = `${textLinkBase} text-muted-foreground`;
// Outbound pill (Bandcamp, Beatport, Discogs): a rounded, outlined target the
// thumb can find, like the pre-redesign store pills. Colour at the call site.
export const pillLink = 'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium transition-colors disabled:opacity-50';
export const pillLinkNeutral = `${pillLink} border-border bg-card text-foreground hover:border-primary/40 hover:bg-secondary`;
// Track marker pill (In your library, In collection, Wantlist, Heard); the
// tone is set per marker in TrackRow.
export const markerPill = 'inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border px-2 py-px text-[11px] font-semibold leading-4';
// Genre pill, tinted by the genre's own colour (set as --genre on the
// element). The text is the colour darkened on the light theme and lifted
// on the dark one, so every genre stays readable on both.
export const genrePill = 'inline-flex items-center whitespace-nowrap rounded-full border border-(--genre)/45 bg-(--genre)/12 font-semibold text-[color-mix(in_oklab,var(--genre)_82%,black)] dark:border-(--genre)/60 dark:bg-(--genre)/25 dark:text-[color-mix(in_oklab,var(--genre)_45%,white)]';
export const modalInput = 'w-full rounded-md border border-border bg-card px-3 py-2 text-[13px] outline-none focus:border-primary';

// Re-points the shadcn tokens at the light brand palette for everything
// inside, whatever theme the app is in — the onboarding is always the light
// sage-paper screen, so its text/borders/inputs must not flip with .dark.
export const lightScope = '[--background:#E9F1E5] [--foreground:#12261B] [--card:#F7FAF3] [--card-foreground:#12261B] [--popover:#F7FAF3] [--popover-foreground:#12261B] [--primary:#165E40] [--primary-foreground:#F4FBEA] [--secondary:#E2EADC] [--secondary-foreground:#12261B] [--muted:#DCE5D5] [--muted-foreground:#48594C] [--accent:#B1F678] [--accent-foreground:#0F4D33] [--border:#CCD8C6] [--input:#F7FAF3] [--ring:#165E40] [--sidebar:#E4ECDF]';

// Horizontal-only, thin-scrollbar tab strip — shared by Sidebar's branch
// tabs and PlaylistsModal's playlist tabs. overflow-y-hidden isn't just
// belt-and-suspenders: overflow-x set to a value other than 'visible' while
// overflow-y stays 'visible' makes the browser force overflow-y to 'auto'
// too (a real CSS quirk, not a typo) — that's what let an intentionally
// horizontal-only tab row pick up a vertical scroll attempt on a two-finger
// swipe. The [&::-webkit-scrollbar] rules + scrollbar-width:thin keep the
// horizontal bar itself slim instead of the OS's fat overlay scrollbar
// briefly covering the tab labels while actively scrolling.
export const hScrollThin = 'overflow-x-auto overflow-y-hidden [scrollbar-width:thin] [&::-webkit-scrollbar]:h-1 [&::-webkit-scrollbar-track]:bg-transparent [&::-webkit-scrollbar-thumb]:rounded-full [&::-webkit-scrollbar-thumb]:bg-border';
