// "Heard" belongs to the track, not to one row of it. The same track shows
// up with different row ids depending on where it was opened: a dashboard
// record is fetched by its own release id, an artist page by the master
// that groups every pressing (reported 2026-12-18: heard on the dashboard,
// not heard on the artist page right after Explore). So besides the row id,
// a play also records a key made of the release artist, the release title
// and the track title, which both rows share. Stored in the same `listens`
// map, so it syncs to the cloud with it and needs no schema change.

const norm = value => (value || '')
  .toLowerCase()
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/&/g, 'and')
  .replace(/[^a-z0-9]/g, ''); // "E.P." and "EP", "A & B" and "A and B" match

// Only for tracks that know their release: a bare title on its own would
// match every unrelated track that happens to share it.
export const heardKey = track => (track?.title && track?.album
  ? `h:${norm(track.releaseArtistName)}|${norm(track.album)}|${norm(track.title)}`
  : null);

export const isHeard = (listens, track) => {
  if (!track) return false;
  if (listens[track.id]?.badged) return true;
  const key = heardKey(track);
  return !!key && !!listens[key]?.badged;
};

export const markHeard = (listens, track) => {
  if (!track) return;
  listens[track.id] = { badged: true };
  const key = heardKey(track);
  if (key) listens[key] = { badged: true };
};
