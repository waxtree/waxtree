// Genres as words with a small colour dot, not tinted pills: the name is
// what a digger reads, the dot only helps the eye match it across releases.
export const GenreList = ({ genres, actions, muted = false, className = '' }) => (
  <span className={`inline-flex flex-wrap items-center gap-x-3 gap-y-1 ${className}`}>
    {genres.map(genre => (
      <span key={genre} className={`inline-flex items-center gap-1.5 whitespace-nowrap ${muted ? 'text-muted-foreground' : 'text-foreground'}`}>
        <span aria-hidden="true" className="size-2 shrink-0 rounded-full" style={{ backgroundColor: actions.genreColor(genre) }} />
        {genre}
      </span>
    ))}
  </span>
);
