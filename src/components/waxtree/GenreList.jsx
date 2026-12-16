import { genrePill } from '@/lib/waxtreeUi';

const SIZES = {
  sm: 'px-2 py-px text-[11px] leading-4',
  md: 'px-2.5 py-0.5 text-[12.5px] leading-5',
};

// Genres as colour-tinted pills, each in its own genre colour, so the eye
// matches the same genre across releases at a glance. `muted` softens the
// secondary ones (the "also" genres in a node header).
export const GenreList = ({ genres, actions, size = 'sm', muted = false, className = '' }) => (
  <span className={`inline-flex flex-wrap items-center gap-1.5 ${className}`}>
    {genres.map(genre => (
      <span key={genre} style={{ '--genre': actions.genreColor(genre) }} className={`${genrePill} ${SIZES[size]} ${muted ? 'opacity-75' : ''}`}>
        {genre}
      </span>
    ))}
  </span>
);
