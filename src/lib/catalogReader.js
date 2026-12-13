// Reads artist/label nodes back out of the shared WaxTree catalog
// (supabase/catalog_v1.sql), so a node someone has already opened loads for
// everyone without going to Discogs.
//
// The catalog rows are turned back into objects shaped exactly like
// Discogs' own API responses (artist/label detail, release listing,
// /releases/{id}), and the engine feeds them through the SAME code it uses
// for real Discogs data (buildTrackEntries etc.). That keeps every track id
// ("{releaseId}-{position}") and field identical, so likes, play history and
// YouTube matches keep pointing at the same tracks.
//
// Every read is best-effort: any error or a slow Supabase answers null and
// the engine falls back to its normal path. Nothing here writes.
import { supabase as sb } from './supabase';

const READ_TIMEOUT_MS = 5000;
const STALE_AFTER_MS = 30 * 24 * 60 * 60 * 1000;
const TRACK_CAP = 200; // same cap fetchReleaseBatches applies to a node
const IN_CHUNK = 40;

const RELEASE_SELECT = [
  'id,discogs_id,title,year,formats,is_vinyl,is_digital,genres,styles,cover_url,thumb_url,videos,parse_version,fetched_at',
  'master:catalog_masters(discogs_id)',
  'tracks:catalog_tracks(idx,position,title,duration_sec,bpm,youtube_video_id,credits:catalog_track_artists(role,sort,artist:catalog_artists(discogs_id,name)))',
  'labels:catalog_release_labels(sort,catno,label:catalog_labels(discogs_id,name))',
  'artists:catalog_release_artists(role,sort,anv,artist:catalog_artists(discogs_id,name))',
].join(',');

const check = ({ data, error }) => {
  if (error) throw error;
  return data;
};
const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));
// Only signed-in users can read the catalog (RLS); without a session every
// read would just fail, so don't even try.
const hasSession = async () => Boolean((await sb.auth.getSession()).data?.session);
const withTimeout = (read) =>
  Promise.race([
    hasSession().then((ok) => (ok ? read() : null)),
    new Promise((resolve) => setTimeout(() => resolve(null), READ_TIMEOUT_MS)),
  ]).catch((error) => {
    console.warn('WaxTree: catalog read failed, using Discogs instead:', error?.message || error);
    return null;
  });
const isStale = (iso) => !iso || Date.now() - new Date(iso).getTime() > STALE_AFTER_MS;
const bySort = (a, b) => (a.sort ?? 0) - (b.sort ?? 0);

// "m:ss" / "h:mm:ss", the way Discogs writes durations.
const formatDuration = (seconds) => {
  if (!seconds) return '';
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = String(seconds % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};

// Backfilled rows have no raw formats, only the two flags the engine needs.
const formatsOf = (row) => {
  if (Array.isArray(row.formats) && row.formats.length) return row.formats;
  return [...(row.is_vinyl ? [{ name: 'Vinyl' }] : []), ...(row.is_digital ? [{ name: 'File' }] : [])];
};

// One catalog release (with its embedded tracks/credits/labels) → the shape
// of Discogs' /releases/{id} response, as far as the engine reads it.
const toDiscogsRelease = (row) => {
  const image = row.cover_url || row.thumb_url;
  return {
    _fromCatalog: true,
    id: row.discogs_id,
    title: row.title,
    year: row.year || 0,
    master_id: row.master?.discogs_id || null,
    formats: formatsOf(row),
    genres: row.genres || [],
    styles: row.styles || [],
    images: image ? [{ type: 'primary', uri: row.cover_url || row.thumb_url, uri150: row.thumb_url || row.cover_url }] : [],
    videos: Array.isArray(row.videos) ? row.videos : [],
    notes: '',
    artists: (row.artists || [])
      .filter((a) => a.role === 'Main' && a.artist)
      .sort(bySort)
      .map((a) => ({ id: a.artist.discogs_id, name: a.artist.name, anv: a.anv || '' })),
    labels: (row.labels || [])
      .filter((l) => l.label)
      .sort(bySort)
      .map((l) => ({ id: l.label.discogs_id, name: l.label.name, catno: l.catno || '' })),
    tracklist: (row.tracks || [])
      .sort((a, b) => a.idx - b.idx)
      .map((t) => ({
        position: t.position || '',
        type_: 'track',
        title: t.title,
        duration: formatDuration(t.duration_sec),
        notes: t.bpm ? `${t.bpm} BPM` : '',
        artists: (t.credits || [])
          .filter((c) => c.role === 'Main' && c.artist)
          .sort(bySort)
          .map((c) => ({ id: c.artist.discogs_id, name: c.artist.name })),
        _videoId: t.youtube_video_id || null,
      })),
  };
};

// Complete releases (tracks + credits stored) by Discogs id → Map(id → rd).
// Releases copied from the old node cache (parse_version 0) only hold the
// tracks that node showed, so they're right for rebuilding the node they
// came from but not as a full tracklist anywhere else: appOnly skips them.
const loadReleases = async (discogsIds, { appOnly = false } = {}) => {
  const map = new Map();
  for (const part of chunks([...new Set(discogsIds)].filter(Boolean), IN_CHUNK)) {
    let query = sb.from('catalog_releases').select(RELEASE_SELECT).in('discogs_id', part).not('fetched_at', 'is', null);
    if (appOnly) query = query.gte('parse_version', 1);
    check(await query).forEach((row) => {
      if (row.tracks?.length) map.set(row.discogs_id, toDiscogsRelease(row));
    });
  }
  return map;
};

// The release a listing entry's tracklist comes from (a master's main
// release), exactly as fetchArtistData/fetchLabelData pick it.
export const releaseIdOf = (rel) => (rel.type === 'master' ? rel.main_release : rel.id) || null;

// For the engine's normal Discogs path: whichever of these releases the
// catalog already has, so only the rest are fetched from Discogs.
export const catalogLoadReleases = async (discogsIds) =>
  (await withTimeout(() => loadReleases(discogsIds, { appOnly: true }))) || new Map();

// Artist names from a label's releases in the catalog, oldest first (the
// order of Discogs' default label listing), for an artist node's "related
// artists" without a Discogs call. Empty when the catalog has none.
export const catalogLabelArtistNames = async (labelDiscogsId) =>
  (await withTimeout(async () => {
    const label = check(await sb.from('catalog_labels').select('id').eq('discogs_id', Number(labelDiscogsId)).maybeSingle());
    if (!label) return [];
    const rows = check(await sb.from('catalog_release_labels')
      .select('release:catalog_releases!inner(year,artist_credit)')
      .eq('label_id', label.id).limit(200));
    return rows
      .map((r) => r.release)
      .filter((r) => r?.artist_credit)
      .sort((a, b) => (a.year || 9999) - (b.year || 9999))
      .map((r) => r.artist_credit);
  })) || [];

// The engine fills each track's videoId from Discogs' video list; tracks
// whose video was matched earlier (stored in the catalog) keep that match.
export const applyCatalogVideoIds = (entries, rd) => {
  if (!rd?._fromCatalog) return;
  entries.forEach((entry, i) => {
    const stored = rd.tracklist[i]?._videoId;
    if (!entry.videoId && stored) entry.videoId = stored;
  });
};

// Would the engine's node loader find every release it needs (up to its
// 200-track cap, newest first) in `rds`?
const coversNode = (relList, rds) => {
  let tracks = 0;
  for (const rel of relList) {
    if (tracks >= TRACK_CAP) return true;
    const id = releaseIdOf(rel);
    if (!id) continue; // a master with no main release: the engine skips it too
    const rd = rds.get(id);
    if (!rd) return false;
    tracks += rd.tracklist.length;
  }
  return true;
};

// Listing entries saved from Discogs' /artists|labels/{id}/releases.
const relFromItem = (item) => {
  const [kind, id] = item.item_ref.split(':');
  return {
    id: Number(id),
    type: kind === 'master' ? 'master' : 'release',
    main_release: item.main_release_ref ? Number(item.main_release_ref.split(':')[1]) : undefined,
    role: item.role || undefined,
    title: item.title || '',
    artist: item.artist_credit || '',
    year: item.year || 0,
    format: item.format || '',
    thumb: item.thumb_url || '',
  };
};

// rels is null when only the count is stored (rows copied from the old
// node cache): the caller then lists the releases linked in the catalog.
const loadDiscography = async (ownerColumn, ownerId) => {
  const disc = check(await sb.from('catalog_discographies').select('id,total_items,listed_at')
    .eq(ownerColumn, ownerId).eq('source', 'discogs').maybeSingle());
  if (!disc) return null;
  const items = check(await sb.from('catalog_discography_items')
    .select('item_ref,main_release_ref,role,title,artist_credit,year,format,thumb_url,sort')
    .eq('discography_id', disc.id).order('sort'));
  return { ...disc, rels: items.length ? items.map(relFromItem) : null };
};

const newestFirst = (a, b) => (b.year || 0) - (a.year || 0) || b.id - a.id;

// Discogs' artist listing shows one entry per master, read through the
// master's main release. Several pressings of one master can be in the
// catalog (one from an artist page, another from a label page): keep only
// the main release, so the node gets the same tracks (and track ids) the
// Discogs listing gives. If the main release isn't known, the newest one.
const groupUnderMasters = (releases) => {
  const byKey = new Map();
  [...releases].sort((a, b) => (b.year || 0) - (a.year || 0) || b.discogs_id - a.discogs_id).forEach((r) => {
    const masterId = r.master?.discogs_id;
    const key = masterId ? `m${masterId}` : `r${r.discogs_id}`;
    const current = byKey.get(key);
    const isMain = masterId && r.master.main_release_discogs_id === r.discogs_id;
    if (!current || (isMain && !current.isMain)) byKey.set(key, { r, isMain });
  });
  return [...byKey.values()]
    .map(({ r }) => (r.master?.discogs_id
      ? { id: r.master.discogs_id, type: 'master', main_release: r.discogs_id, role: 'Main', title: r.title, year: r.year || 0, thumb: r.thumb_url || '' }
      : { id: r.discogs_id, type: 'release', role: 'Main', title: r.title, year: r.year || 0, thumb: r.thumb_url || '' }))
    .sort(newestFirst);
};

const loadArtist = async (discogsId) => {
  const row = check(await sb.from('catalog_artists')
    .select('id,discogs_id,name,real_name,profile,image_url,urls,bandcamp_url,wiki_bio,fetched_at')
    .eq('discogs_id', discogsId).maybeSingle());
  if (!row?.fetched_at) return null;

  const aliases = check(await sb.from('catalog_artist_links')
    .select('related:catalog_artists!catalog_artist_links_related_id_fkey(discogs_id,name)')
    .eq('artist_id', row.id).eq('kind', 'alias'));

  // Listing saved from Discogs when there is one; otherwise (nodes copied
  // from the old node cache) the releases linked to this artist as Main.
  const disc = await loadDiscography('artist_id', row.id);
  let relList = disc?.rels;
  if (!relList) {
    const linked = check(await sb.from('catalog_release_artists')
      .select('release:catalog_releases!inner(discogs_id,title,year,thumb_url,fetched_at,master:catalog_masters(discogs_id,main_release_discogs_id))')
      .eq('artist_id', row.id).eq('role', 'Main').not('release.fetched_at', 'is', null));
    relList = groupUnderMasters(linked.map((l) => l.release).filter(Boolean));
  }
  if (!relList.length) return null;

  // The same release set the engine walks: Main releases, or all if none.
  const mainRels = relList.filter((r) => r.role === 'Main');
  const walked = mainRels.length ? mainRels : relList;
  const rds = await loadReleases(walked.map(releaseIdOf));
  return {
    artData: {
      id: row.discogs_id,
      name: row.name,
      realname: row.real_name || '',
      profile: row.profile || row.wiki_bio || '',
      images: row.image_url ? [{ type: 'primary', uri: row.image_url }] : [],
      aliases: aliases.filter((a) => a.related).map((a) => ({ id: a.related.discogs_id, name: a.related.name })),
      urls: [...(row.urls || []), ...(row.bandcamp_url ? [row.bandcamp_url] : [])],
    },
    relData: { releases: relList, pagination: { items: disc?.total_items ?? relList.length } },
    // The node's release count as the old node showed it, when the full
    // listing isn't stored (otherwise the engine counts the listing).
    trackCount: disc && !disc.rels ? disc.total_items : null,
    rds,
    complete: coversNode(walked, rds),
    stale: isStale(row.fetched_at) || Boolean(disc && isStale(disc.listed_at)),
  };
};

const loadLabel = async (discogsId) => {
  const row = check(await sb.from('catalog_labels')
    .select('id,discogs_id,name,profile,image_url,urls,bandcamp_url,country,wiki_bio,fetched_at,parent_label_id')
    .eq('discogs_id', discogsId).maybeSingle());
  if (!row?.fetched_at) return null;

  const parent = row.parent_label_id
    ? check(await sb.from('catalog_labels').select('discogs_id,name').eq('id', row.parent_label_id).maybeSingle())
    : null;
  const sublabels = check(await sb.from('catalog_labels').select('discogs_id,name').eq('parent_label_id', row.id));

  const disc = await loadDiscography('label_id', row.id);
  let relList = disc?.rels;
  if (!relList) {
    const linked = check(await sb.from('catalog_release_labels')
      .select('catno,release:catalog_releases!inner(discogs_id,title,year,thumb_url,artist_credit,fetched_at)')
      .eq('label_id', row.id).not('release.fetched_at', 'is', null));
    const seen = new Set();
    relList = linked
      .filter((l) => l.release && !seen.has(l.release.discogs_id) && seen.add(l.release.discogs_id))
      .map((l) => ({
        id: l.release.discogs_id, type: 'release', title: l.release.title, year: l.release.year || 0,
        thumb: l.release.thumb_url || '', artist: l.release.artist_credit || '', catno: l.catno || '',
      }))
      .sort(newestFirst);
  }
  if (!relList.length) return null;

  // Label listings hold releases only; the engine fetches each by its id.
  const releasesOnly = relList.filter((r) => r.type === 'release');
  const rds = await loadReleases(releasesOnly.map((r) => r.id));
  return {
    labData: {
      id: row.discogs_id,
      name: row.name,
      profile: row.profile || row.wiki_bio || '',
      images: row.image_url ? [{ type: 'primary', uri: row.image_url }] : [],
      sublabels: sublabels.map((s) => ({ id: s.discogs_id, name: s.name })),
      parent_label: parent ? { id: parent.discogs_id, name: parent.name } : null,
      country: row.country || null,
      urls: [...(row.urls || []), ...(row.bandcamp_url ? [row.bandcamp_url] : [])],
    },
    relData: { releases: releasesOnly, pagination: { items: disc?.total_items ?? releasesOnly.length } },
    rds,
    complete: coversNode(releasesOnly, rds),
    stale: isStale(row.fetched_at) || Boolean(disc && isStale(disc.listed_at)),
  };
};

// Everything the engine needs to build an artist/label node from the
// catalog, or null when the catalog doesn't have it (or can't answer).
// complete=false means some needed releases are missing: the engine then
// lists from Discogs and fetches only those (catalogLoadReleases).
export const catalogLoadArtist = (discogsId) => withTimeout(() => loadArtist(Number(discogsId)));
export const catalogLoadLabel = (discogsId) => withTimeout(() => loadLabel(Number(discogsId)));
