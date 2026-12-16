import { ArrowUpRight } from 'lucide-react';
import { useState } from 'react';
import { pillLink } from '@/lib/waxtreeUi';

export const StoreButton = ({ source, directUrl, artistProfileUrl, releaseTitle, artist, label, catno, knownBandUrl, trackTitles, actions }) => {
  const [loading, setLoading] = useState(false);
  const isBandcamp = source === 'bc';
  const open = async () => {
    if (directUrl) { window.open(directUrl, '_blank', 'noreferrer'); return; }
    // No confirmed link for THIS specific release, but the artist/label's
    // own Bandcamp page is already known (see getBandcampArtistUrl) —
    // land there instead of running a generic on-click search that isn't
    // guaranteed to even be about them.
    if (artistProfileUrl) { window.open(artistProfileUrl, '_blank', 'noreferrer'); return; }
    const nextTab = window.open('about:blank', '_blank');
    setLoading(true);
    const url = await actions.resolveStoreUrl(source, { artist, label, title: releaseTitle, catno, knownBandUrl, trackTitles });
    setLoading(false);
    if (nextTab && !nextTab.closed) nextTab.location.href = url;
    else window.open(url, '_blank', 'noreferrer');
  };
  // A confirmed page for this exact release is a tinted pill in the store's
  // own colour; a search fallback is a plain outlined one, so the eye learns
  // which one is a sure thing.
  const name = isBandcamp ? 'Bandcamp' : 'Beatport';
  const tone = isBandcamp
    ? directUrl ? 'border-[#1DA0C3]/55 bg-[#1DA0C3]/10 text-foreground hover:border-[#1DA0C3] hover:bg-[#1DA0C3]/20' : 'border-border bg-card text-muted-foreground hover:border-[#1DA0C3] hover:text-foreground'
    : directUrl ? 'border-[#01E47C]/70 bg-[#01E47C]/12 text-foreground hover:border-[#01E47C] hover:bg-[#01E47C]/22' : 'border-border bg-card text-muted-foreground hover:border-[#01E47C] hover:text-foreground';

  return (
    <button
      type="button"
      disabled={loading}
      onClick={open}
      title={directUrl ? `Open this release on ${name}` : `Search ${name}`}
      className={`${pillLink} ${tone}`}
    >
      {loading ? 'Opening…' : name}
      <ArrowUpRight aria-hidden="true" className="size-3" />
    </button>
  );
};
