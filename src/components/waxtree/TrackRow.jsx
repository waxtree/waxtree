import { Check, Headphones, Heart, MoreHorizontal, Play, Tag } from 'lucide-react';
import { useState } from 'react';
import { PlaylistDrop } from '@/components/waxtree/PlaylistDrop';
import { isHeard, markHeard } from '@/lib/heard';
import { useAudioPreviewSource } from '@/lib/useAudioPreviewSource';
import { useDismiss } from '@/lib/useDismiss';
import { markerPill } from '@/lib/waxtreeUi';

export const TrackRow = ({ track, node, isLabel, primaryArtist, state, actions, playlistOpen, setPlaylistOpen, hardwaxUrl, releaseArtist, releaseTitle, releaseLabel, catno, trackIndex, releaseTrackCount }) => {
  const artist = isLabel ? track.label : (track.trackArtistName || track.releaseArtistName || node.name);
  const [helpOpen, setHelpOpen] = useState(false);
  const playlistRef = useDismiss(playlistOpen, () => setPlaylistOpen(false));
  const helpRef = useDismiss(helpOpen, () => setHelpOpen(false));

  // Playback source resolution — see useAudioPreviewSource's own comment
  // for the full priority order (Bandcamp -> Deezer -> YouTube -> record
  // stores). Shared with QueueRow (playlists/likes), which reconstructs
  // the same ctx fields from a bare track object instead of a live node.
  const { audioPreview, resolvedVideo, discogsVideo, hasPlayable, playBest } = useAudioPreviewSource(track, {
    artist,
    labelNameForSearch: isLabel ? node.name : track.label,
    releaseArtist, releaseTitle, releaseLabel, catno, trackIndex, releaseTrackCount, hardwaxUrl,
  }, actions);

  const liked = !!state.likes[track.id];
  const queued = state.dasAscoltare.some(item => item.id === track.id);
  const trackWithArtist = { ...track, artistName: artist };
  const owned = actions.isOwned(track.title, artist, track.duration);
  const featuring = primaryArtist && track.label && track.label !== primaryArtist
    ? track.label.split(',').map(value => value.trim()).filter(value => value && actions.normalizeStr(value) !== actions.normalizeStr(primaryArtist))
    : [];

  // Small pill markers: what you own, what you want, what you've heard. Each
  // keeps one colour of its own; Heard is the brand lime with a check.
  const markers = [
    owned && { key: 'owned', text: 'In your library', className: 'border-primary/40 bg-primary/10 text-primary' },
    actions.inDiscogsCollection(track) && { key: 'collection', text: 'In collection', className: 'border-[#8A5A12]/40 bg-[#8A5A12]/10 text-[#8A5A12] dark:border-[#E2B064]/45 dark:bg-[#E2B064]/12 dark:text-[#E2B064]' },
    actions.inDiscogsWantlist(track) && { key: 'wantlist', text: 'Wantlist', className: 'border-[#2F4F6E]/40 bg-[#2F4F6E]/10 text-[#2F4F6E] dark:border-[#9DB8D6]/45 dark:bg-[#9DB8D6]/12 dark:text-[#9DB8D6]' },
    isHeard(state.listens, track) && { key: 'heard', text: 'Heard', icon: true, className: 'border-accent-foreground/25 bg-accent/70 text-accent-foreground dark:border-accent/40 dark:bg-accent/15 dark:text-accent' },
  ].filter(Boolean);
  const iconButton = 'flex size-7 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-card focus-visible:opacity-100 [@media(hover:none)]:opacity-100';

  return (
    <li data-tour="track-actions" className="group/track relative flex min-w-0 items-center gap-2.5 rounded-md py-1 pl-1 pr-0.5 transition-colors hover:bg-secondary/70">
      {/* One Play button per row: it plays the best available source
          (Deezer preview, then Discogs/YouTube video, then store preview).
          Headphones when that is a short audio preview, a triangle for a
          full video or the "search YouTube" fallback. */}
      <button
        type="button"
        onClick={playBest}
        aria-label={`${audioPreview ? 'Play preview of' : (resolvedVideo || discogsVideo) ? 'Play' : 'Search YouTube for'} ${track.title}`}
        title={audioPreview ? 'Play preview' : (resolvedVideo || discogsVideo) ? 'Play' : 'Search on YouTube'}
        className={`flex size-7 shrink-0 items-center justify-center rounded-full transition-colors ${hasPlayable ? 'bg-primary text-primary-foreground hover:bg-primary/85' : 'bg-card text-muted-foreground ring-1 ring-border hover:text-foreground'}`}
      >
        {audioPreview ? <Headphones aria-hidden="true" className="size-3.5" /> : <Play aria-hidden="true" className="ml-px size-3 fill-current" />}
      </button>
      <span className="min-w-0 truncate text-sm">
        {track.title}
        {featuring.length > 0 && <span className="text-muted-foreground"> with {featuring.join(', ')}</span>}
      </span>
      {markers.map(marker => <span key={marker.key} className={`${markerPill} ${marker.className}`}>{marker.icon && <Check aria-hidden="true" className="size-3" />}{marker.text}</span>)}
      <span className="ml-auto flex shrink-0 items-center gap-0.5">
        {track.bpm && <span className="mr-2 whitespace-nowrap text-xs tabular-nums text-muted-foreground">{track.bpm} bpm</span>}
        {track.duration && <span className="mr-1.5 min-w-[2.25rem] text-right text-[13px] tabular-nums text-muted-foreground">{track.duration}</span>}
        <button type="button" aria-label={liked ? 'Unlike' : 'Like'} aria-pressed={liked} title="Like" data-tour="track-like" onClick={() => actions.toggleLike(track.id)} className={`${iconButton} ${liked ? 'text-primary' : 'text-muted-foreground opacity-0 hover:text-foreground group-hover/track:opacity-100'}`}>
          <Heart aria-hidden="true" className={`size-3.5 ${liked ? 'fill-current' : ''}`} />
        </button>
        <span ref={playlistRef} className="relative flex shrink-0 items-center">
          <button type="button" aria-label="Add to playlist" aria-expanded={playlistOpen} title="Add to playlist" data-tour="track-save" onClick={() => setPlaylistOpen(!playlistOpen)} className={`${iconButton} ${queued || playlistOpen ? 'text-primary' : 'text-muted-foreground opacity-0 hover:text-foreground group-hover/track:opacity-100'}`}>
            <Tag aria-hidden="true" className="size-3.5" />
          </button>
          {playlistOpen && <PlaylistDrop track={trackWithArtist} node={node} state={state} actions={actions} onClose={() => setPlaylistOpen(false)} />}
        </span>
        {/* The "no video" menu takes no room until the row is hovered (or
            the menu is open), so every duration stays in one column. Touch
            screens have no hover: there every row keeps that room, with an
            empty spacer where the menu isn't needed. */}
        {(resolvedVideo || discogsVideo) && <span aria-hidden="true" className="hidden size-7 shrink-0 [@media(hover:none)]:block" />}
        {!resolvedVideo && !discogsVideo && (
          <span ref={helpRef} className={`relative shrink-0 ${helpOpen ? 'block' : 'hidden group-hover/track:block group-focus-within/track:block [@media(hover:none)]:block'}`}>
            <button type="button" aria-label="No video found: more options" aria-expanded={helpOpen} title="No video found" onClick={() => setHelpOpen(value => !value)} className={`${iconButton} ${helpOpen ? 'text-foreground' : 'text-muted-foreground opacity-0 hover:text-foreground group-hover/track:opacity-100'}`}>
              <MoreHorizontal aria-hidden="true" className="size-4" />
            </button>
            {helpOpen && (
              <div className="absolute right-0 top-full z-50 mt-1 min-w-[200px] overflow-hidden rounded-md border border-border bg-popover p-1 text-[13px] shadow-[var(--wt-shadow)]">
                <button type="button" onClick={() => { actions.mutateState(value => { markHeard(value.listens, track); }); setHelpOpen(false); }} className="block w-full rounded-sm px-2.5 py-2 text-left hover:bg-secondary">Mark as heard</button>
                <button
                  type="button"
                  onClick={() => {
                    const input = prompt(`Paste the YouTube link for "${track.title}":`, '');
                    const id = actions.parseYoutubeUrlInput(input);
                    if (!id) { if (input) alert("That doesn't look like a valid YouTube link."); return; }
                    actions.submitYoutubeLink(track.id, id);
                    setHelpOpen(false);
                  }}
                  className="block w-full rounded-sm px-2.5 py-2 text-left hover:bg-secondary"
                >
                  Add a YouTube link
                </button>
              </div>
            )}
          </span>
        )}
      </span>
    </li>
  );
};
