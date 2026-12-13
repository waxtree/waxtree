// Writes what the app fetches from Discogs and Bandcamp into the shared
// WaxTree catalog (supabase/catalog_v1.sql), so the next person to open the
// same artist/label can be served from our own database.
//
// Write-only for now: nothing in the app reads these tables yet, so a
// failure here can never change what a user sees. Every call is fire-and-
// forget; jobs are collected for a couple of seconds and written in small
// batches, one batch at a time, so a big discography costs a few dozen
// Supabase requests instead of hundreds.
//
// Identity rules (see the SQL header): rows are keyed by discogs_id or by a
// normalised bandcamp_url; we never match an artist by name. A Bandcamp page
// is only attached to a Discogs artist/label when the engine has already
// verified it belongs to them (Discogs' own profile link, or the identity
// check in resolveBandcampCatalogUrl) — callers must not pass unverified
// domains.
import { supabase as sb } from './supabase';

const PARSE_VERSION = 1;
const FLUSH_DELAY_MS = 2000;
const RELEASES_PER_BATCH = 10;
const IN_CHUNK = 50; // ids per ".in()" filter, keeps request URLs short
const PAUSE_ON_SETUP_ERROR_MS = 10 * 60 * 1000;
// Postgres/PostgREST codes meaning "the catalog isn't set up / not allowed":
// table missing (42P01, PGRST205), column missing (PGRST204), RLS (42501).
const SETUP_ERROR_CODES = new Set(['42P01', 'PGRST205', 'PGRST204', '42501']);

const pending = {
  masters: new Map(),
  artists: new Map(),
  labels: new Map(),
  releases: new Map(),
  releasesSolo: [], // releases from a batch Postgres refused, retried one by one
  listings: [],
  bcDiscographies: [],
  bcReleases: [],
};
const written = new Set(); // job keys already written this session
let pausedUntil = 0;
let flushTimer = null;
let flushing = false;

// ───────────── Value cleaning (one bad value rejects a whole upsert) ─────────────

const text = (value, max) => {
  if (value == null) return null;
  const trimmed = String(value).trim();
  return trimmed ? trimmed.slice(0, max) : null;
};
const year = (value) => {
  const n = parseInt(value, 10);
  return n >= 1850 && n <= 2100 ? n : null;
};
const positiveId = (value) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : null;
};
const durationSeconds = (value) => {
  if (!value) return null;
  const parts = String(value).trim().split(':').map(Number);
  if (!parts.length || parts.some((p) => Number.isNaN(p))) return null;
  const seconds = Math.round(parts.reduce((total, p) => total * 60 + p, 0));
  return seconds > 0 && seconds <= 86400 ? seconds : null;
};
const bpmFrom = (notes) => {
  const s = notes || '';
  const m = s.match(/\b(\d{2,3})\s*bpm\b/i) || s.match(/bpm[:\s]+(\d{2,3})/i);
  const n = m ? parseInt(m[1], 10) : null;
  return n >= 1 && n <= 999 ? n : null;
};
const youtubeId = (value) => (/^[A-Za-z0-9_-]{11}$/.test(value || '') ? value : null);
const textList = (list, maxItems, maxLen = 200) =>
  (list || []).map((v) => text(v, maxLen)).filter(Boolean).slice(0, maxItems);
const jsonList = (list, maxBytes) => {
  const arr = Array.isArray(list) ? list : [];
  return JSON.stringify(arr).length <= maxBytes ? arr : [];
};
const stripMarkup = (bio) =>
  (bio || '')
    .replace(/\[a\d*=([^\]]+)\]/g, '$1')
    .replace(/\[l=([^\]]+)\]/g, '$1')
    .replace(/\[url=[^\]]*\]([^[]*)\[\/url\]/g, '$1')
    .replace(/\[[^\]]*\]/g, '')
    .trim();
const primaryImage = (images) => {
  const img = (images || []).find((i) => i.type === 'primary') || (images || [])[0];
  return img || null;
};

// Bandcamp addresses, normalised the way the SQL CHECKs expect.
const bandcampRoot = (url) => {
  try {
    const host = new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    return /^[a-z0-9.-]+$/.test(host) ? `https://${host}` : null;
  } catch {
    return null;
  }
};
const bandcampItem = (url) => {
  try {
    const u = new URL(url);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const path = u.pathname.replace(/\/+$/, '');
    return /^[a-z0-9.-]+$/.test(host) && /^\/(album|track)\/[^/\s]+$/.test(path) ? `https://${host}${path}` : null;
  } catch {
    return null;
  }
};
// The first Bandcamp link in a Discogs profile's urls — the artist's/label's
// own claim, which the engine already treats as authoritative.
const bandcampFromUrls = (urls) => {
  const hit = (urls || []).find((u) => /^https?:\/\/[^/?#]+\.bandcamp\.com/i.test(u || ''));
  return hit ? bandcampRoot(hit) : null;
};

const isDigitalFormat = (formats) =>
  formats.some((f) => /^file$/i.test(f.name || '') || (f.descriptions || []).some((d) => /mp3|flac|wav|aac|digital|lossless|download/i.test(d)));
const isVinylFormat = (formats) => formats.some((f) => /vinyl/i.test(f.name || ''));
const releaseTypeOf = (formats) => {
  const words = new Set(
    formats
      .flatMap((f) => [...(f.descriptions || []), f.text || ''])
      .join(' ')
      .toLowerCase()
      .split(/[^a-z0-9-]+/),
  );
  if (words.has('compilation')) return 'compilation';
  if (words.has('mixed')) return 'mix';
  if (words.has('ep')) return 'ep';
  if (words.has('lp') || words.has('album')) return 'album';
  if (words.has('single') || words.has('maxi-single')) return 'single';
  return 'other';
};
// "Written-By, Producer" → two roles; commas inside [brackets] stay put.
const splitRoles = (role) =>
  String(role || '')
    .split(/,\s*(?![^[]*\])/)
    .map((r) => text(r, 200))
    .filter(Boolean);
// "Artist A & Artist B" exactly as Discogs prints it, "(2)" suffixes removed.
const creditLine = (artists) =>
  text(
    (artists || [])
      .map((a, i, all) => {
        const name = (a.anv || a.name || '').replace(/\s\(\d+\)$/, '');
        const join = i < all.length - 1 ? ` ${(a.join || ',').trim()} ` : '';
        return name + join.replace(/\s,\s$/, ', ');
      })
      .join(''),
    1000,
  );
const validCredits = (artists) => (artists || []).filter((a) => positiveId(a.id) && text(a.name, 500));
const tracklistOf = (rd) => (rd.tracklist || []).filter((t) => t.type_ !== 'heading' && t.type_ !== 'index' && text(t.title, 1000));

const dedupe = (rows, keyOf) => [...new Map(rows.map((r) => [keyOf(r), r])).values()];
const chunks = (list, size) => Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, i * size + size));

// ───────────── Supabase helpers ─────────────

const check = ({ data, error }) => {
  if (error) throw error;
  return data || [];
};
const upsertRows = async (table, rows, onConflict, select) => {
  if (!rows.length) return [];
  let query = sb.from(table).upsert(rows, { onConflict });
  if (select) query = query.select(select);
  return check(await query);
};
// Stubs never overwrite an existing row (ON CONFLICT DO NOTHING).
const insertStubs = async (table, rows, onConflict) => {
  if (!rows.length) return;
  check(await sb.from(table).upsert(rows, { onConflict, ignoreDuplicates: true }));
};
// key column value → our uuid, for every value that has a row.
const idsBy = async (table, column, values) => {
  const map = new Map();
  for (const part of chunks([...new Set(values)], IN_CHUNK)) {
    check(await sb.from(table).select(`id,${column}`).in(column, part)).forEach((row) => map.set(row[column], row.id));
  }
  return map;
};
const stubAndResolve = async (table, rows, column) => {
  await insertStubs(table, rows, column);
  return idsBy(table, column, rows.map((r) => r[column]));
};
const markFetched = async (table, ids) => {
  for (const part of chunks(ids, IN_CHUNK)) {
    check(await sb.from(table).update({ fetched_at: new Date().toISOString() }).in('id', part));
  }
};
// Attach a verified Bandcamp page to a row that has none yet. If another row
// already owns that page, Postgres refuses (unique) and the two rows stay
// apart until someone merges them by hand.
const attachBandcamp = async (table, id, root) => {
  const { error } = await sb.from(table).update({ bandcamp_url: root }).eq('id', id).is('bandcamp_url', null);
  if (error && error.code !== '23505') throw error;
};

// ───────────── Discogs writers ─────────────

const writeMasters = async (masters) => {
  const rows = masters
    .filter((m) => positiveId(m.id) && text(m.title, 1000))
    .map((m) => ({
      discogs_id: m.id,
      title: text(m.title, 1000),
      year: year(m.year),
      main_release_discogs_id: positiveId(m.main_release),
      fetched_at: new Date().toISOString(),
    }));
  await upsertRows('catalog_masters', dedupe(rows, (r) => r.discogs_id), 'discogs_id');
};

const writeArtistLinks = async (artistId, ad) => {
  const related = [
    ...(ad.aliases || []).map((a) => ({ ...a, kind: 'alias' })),
    ...(ad.members || []).map((a) => ({ ...a, kind: 'member' })),
    ...(ad.groups || []).map((a) => ({ ...a, kind: 'group' })),
  ].filter((a) => positiveId(a.id) && text(a.name, 500) && a.id !== ad.id);
  if (!related.length) return;
  const ids = await stubAndResolve(
    'catalog_artists',
    dedupe(related.map((a) => ({ discogs_id: a.id, name: text(a.name, 500) })), (r) => r.discogs_id),
    'discogs_id',
  );
  const links = related
    .filter((a) => ids.has(a.id))
    .map((a) => ({ artist_id: artistId, related_id: ids.get(a.id), kind: a.kind }));
  await insertStubs('catalog_artist_links', dedupe(links, (l) => `${l.related_id}:${l.kind}`), 'artist_id,related_id,kind');
};

const writeArtists = async (artists) => {
  for (const ad of artists) {
    if (!positiveId(ad.id) || !text(ad.name, 500)) continue;
    const [row] = await upsertRows(
      'catalog_artists',
      [{
        discogs_id: ad.id,
        name: text(ad.name, 500),
        real_name: text(ad.realname, 500),
        profile: text(stripMarkup(ad.profile), 20000),
        image_url: text(primaryImage(ad.images)?.uri, 1000),
        urls: textList(ad.urls, 50, 1000),
        parse_version: PARSE_VERSION,
        fetched_at: new Date().toISOString(),
      }],
      'discogs_id',
      'id',
    );
    if (!row) continue;
    await writeArtistLinks(row.id, ad);
    const root = bandcampFromUrls(ad.urls);
    if (root) await attachBandcamp('catalog_artists', row.id, root);
  }
};

const writeLabels = async (labels) => {
  for (const ld of labels) {
    if (!positiveId(ld.id) || !text(ld.name, 500)) continue;
    const parent = ld.parent_label && positiveId(ld.parent_label.id) && text(ld.parent_label.name, 500) ? ld.parent_label : null;
    const parentIds = parent
      ? await stubAndResolve('catalog_labels', [{ discogs_id: parent.id, name: text(parent.name, 500) }], 'discogs_id')
      : new Map();
    const [row] = await upsertRows(
      'catalog_labels',
      [{
        discogs_id: ld.id,
        name: text(ld.name, 500),
        profile: text(stripMarkup(ld.profile), 20000),
        image_url: text(primaryImage(ld.images)?.uri, 1000),
        urls: textList(ld.urls, 50, 1000),
        country: text(ld.country, 100),
        parent_label_id: parent ? parentIds.get(parent.id) || null : null,
        parse_version: PARSE_VERSION,
        fetched_at: new Date().toISOString(),
      }],
      'discogs_id',
      'id',
    );
    if (!row) continue;
    const subs = (ld.sublabels || []).filter((s) => positiveId(s.id) && text(s.name, 500) && s.id !== ld.id);
    if (subs.length) {
      const subIds = await stubAndResolve(
        'catalog_labels',
        dedupe(subs.map((s) => ({ discogs_id: s.id, name: text(s.name, 500) })), (r) => r.discogs_id),
        'discogs_id',
      );
      for (const part of chunks([...subIds.values()], IN_CHUNK)) {
        check(await sb.from('catalog_labels').update({ parent_label_id: row.id }).in('id', part));
      }
    }
    const root = bandcampFromUrls(ld.urls);
    if (root) await attachBandcamp('catalog_labels', row.id, root);
  }
};

const releaseRow = (rd, masterIds) => {
  const formats = Array.isArray(rd.formats) ? rd.formats : [];
  const img = primaryImage(rd.images);
  return {
    discogs_id: rd.id,
    master_id: masterIds.get(rd.master_id) || null,
    title: text(rd.title, 1000) || 'Untitled',
    artist_credit: creditLine(rd.artists),
    year: year(rd.year),
    released: text(rd.released, 20),
    country: text(rd.country, 100),
    release_type: releaseTypeOf(formats),
    formats: jsonList(formats, 3500),
    is_vinyl: isVinylFormat(formats),
    is_digital: isDigitalFormat(formats),
    genres: textList(rd.genres, 20),
    styles: textList(rd.styles, 30),
    cover_url: text(img?.uri, 1000),
    thumb_url: text(img?.uri150 || rd.thumb, 1000),
    videos: jsonList((rd.videos || []).map((v) => ({ uri: v.uri, title: v.title, duration: v.duration })), 45000),
    community_have: Number.isInteger(rd.community?.have) && rd.community.have >= 0 ? rd.community.have : null,
    community_want: Number.isInteger(rd.community?.want) && rd.community.want >= 0 ? rd.community.want : null,
    parse_version: PARSE_VERSION,
  };
};

const writeReleases = async (rds) => {
  // 1. Everything a release points at must exist first (stubs).
  const artistStubs = [];
  const labelStubs = [];
  const masterStubs = [];
  rds.forEach((rd) => {
    const trackCredits = tracklistOf(rd).flatMap((t) => [...validCredits(t.artists), ...validCredits(t.extraartists)]);
    [...validCredits(rd.artists), ...validCredits(rd.extraartists), ...trackCredits].forEach((a) =>
      artistStubs.push({ discogs_id: a.id, name: text(a.name, 500) }));
    (rd.labels || []).filter((l) => positiveId(l.id) && text(l.name, 500)).forEach((l) =>
      labelStubs.push({ discogs_id: l.id, name: text(l.name, 500) }));
    if (positiveId(rd.master_id)) {
      masterStubs.push({ discogs_id: rd.master_id, title: text(rd.title, 1000) || 'Untitled', year: year(rd.year) });
    }
  });
  const artistIds = await stubAndResolve('catalog_artists', dedupe(artistStubs, (r) => r.discogs_id), 'discogs_id');
  const labelIds = await stubAndResolve('catalog_labels', dedupe(labelStubs, (r) => r.discogs_id), 'discogs_id');
  const masterIds = await stubAndResolve('catalog_masters', dedupe(masterStubs, (r) => r.discogs_id), 'discogs_id');

  // 2. The releases themselves.
  const saved = await upsertRows('catalog_releases', rds.map((rd) => releaseRow(rd, masterIds)), 'discogs_id', 'id,discogs_id');
  const releaseIds = new Map(saved.map((r) => [r.discogs_id, r.id]));

  // 3. Tracks and credits.
  const tracks = [];
  const releaseArtists = [];
  const trackArtists = [];
  const releaseLabels = [];
  rds.forEach((rd) => {
    const releaseId = releaseIds.get(rd.id);
    if (!releaseId) return;
    const releaseBpm = bpmFrom(rd.notes);
    validCredits(rd.artists).forEach((a, i) =>
      releaseArtists.push({ release_id: releaseId, artist_id: artistIds.get(a.id), role: 'Main', anv: text(a.anv, 500), sort: i }));
    validCredits(rd.extraartists).forEach((a, i) =>
      splitRoles(a.role).forEach((role) =>
        releaseArtists.push({ release_id: releaseId, artist_id: artistIds.get(a.id), role, anv: text(a.anv, 500), sort: 100 + i })));
    (rd.labels || []).filter((l) => labelIds.has(l.id)).forEach((l, i) =>
      releaseLabels.push({ release_id: releaseId, label_id: labelIds.get(l.id), catno: text(l.catno, 100) || '', sort: i }));
    tracklistOf(rd).slice(0, 1000).forEach((t, idx) => {
      tracks.push({
        release_id: releaseId,
        idx,
        position: text(t.position, 20),
        title: text(t.title, 1000),
        artist_credit: t.artists?.length ? creditLine(t.artists) : null,
        duration_sec: durationSeconds(t.duration),
        bpm: bpmFrom(t.notes) || releaseBpm,
        youtube_video_id: null, // matched later from the release's videos / YouTube search
      });
      validCredits(t.artists).forEach((a, i) =>
        trackArtists.push({ release_id: releaseId, idx, artist_id: artistIds.get(a.id), role: 'Main', anv: text(a.anv, 500), sort: i }));
      validCredits(t.extraartists).forEach((a, i) =>
        splitRoles(a.role).forEach((role) =>
          trackArtists.push({ release_id: releaseId, idx, artist_id: artistIds.get(a.id), role, anv: text(a.anv, 500), sort: 100 + i })));
    });
  });
  const known = (row) => Boolean(row.artist_id);
  await upsertRows('catalog_tracks', tracks, 'release_id,idx');
  await upsertRows('catalog_release_artists', dedupe(releaseArtists.filter(known), (r) => `${r.release_id}:${r.artist_id}:${r.role}`), 'release_id,artist_id,role');
  await upsertRows('catalog_track_artists', dedupe(trackArtists.filter(known), (r) => `${r.release_id}:${r.idx}:${r.artist_id}:${r.role}`), 'release_id,idx,artist_id,role');
  await upsertRows('catalog_release_labels', dedupe(releaseLabels, (r) => `${r.release_id}:${r.label_id}:${r.catno}`), 'release_id,label_id,catno');

  // 4. Only now is the release complete.
  await markFetched('catalog_releases', [...releaseIds.values()]);
};

// Saves one page of an artist's/label's Discogs release listing. Needs the
// artist/label row to exist already (its detail call is written earlier in
// the same flush), because the listing itself carries no name for a stub.
const writeListing = async ({ ownerType, ownerDiscogsId, data, page, perPage }) => {
  const table = ownerType === 'label' ? 'catalog_labels' : 'catalog_artists';
  const ownerColumn = ownerType === 'label' ? 'label_id' : 'artist_id';
  const ownerId = (await idsBy(table, 'discogs_id', [ownerDiscogsId])).get(ownerDiscogsId);
  if (!ownerId) return;
  const total = Number.isInteger(data.pagination?.items) ? data.pagination.items : null;
  const [disc] = await upsertRows(
    'catalog_discographies',
    [{ [ownerColumn]: ownerId, source: 'discogs', total_items: total, listed_at: new Date().toISOString() }],
    `${ownerColumn},source`,
    'id',
  );
  if (!disc) return;
  const items = (data.releases || [])
    .filter((r) => positiveId(r.id))
    .map((r, i) => ({
      discography_id: disc.id,
      item_ref: `${r.type === 'master' ? 'master' : 'release'}:${r.id}`,
      main_release_ref: positiveId(r.main_release) ? `release:${r.main_release}` : null,
      role: text(r.role, 200),
      title: text(r.title, 1000),
      artist_credit: text(r.artist, 1000),
      year: year(r.year),
      format: text(r.format, 300),
      thumb_url: text(r.thumb, 1000),
      sort: (page - 1) * perPage + i,
    }));
  await upsertRows('catalog_discography_items', dedupe(items, (r) => r.item_ref), 'discography_id,item_ref');
  const { count, error } = await sb
    .from('catalog_discography_items')
    .select('item_ref', { count: 'exact', head: true })
    .eq('discography_id', disc.id);
  if (error) throw error;
  check(await sb
    .from('catalog_discographies')
    .update({ listed_items: count, complete: total != null && count >= total })
    .eq('id', disc.id));
};

// ───────────── Bandcamp writers ─────────────

// Finds (or creates) the catalog row that owns a Bandcamp page.
// owner.discogsId set = the engine verified this page belongs to that
// Discogs artist/label, so the page is attached to that row when possible.
const bandcampOwner = async ({ ownerType, discogsId, name, root, bandName, bandImage }) => {
  const table = ownerType === 'label' ? 'catalog_labels' : 'catalog_artists';
  const [byPage] = check(await sb.from(table).select('id,discogs_id').eq('bandcamp_url', root).limit(1));
  if (byPage) {
    // A Bandcamp-only row: refresh what Bandcamp says about it. A row that
    // also has Discogs data keeps its Discogs name.
    if (!byPage.discogs_id) {
      check(await sb.from(table).update({
        name: text(bandName || name, 500) || 'Unknown',
        image_url: text(bandImage, 1000),
        fetched_at: new Date().toISOString(),
      }).eq('id', byPage.id));
    }
    return byPage.id;
  }
  if (positiveId(discogsId)) {
    const discogsRowId = (await stubAndResolve(table, [{ discogs_id: discogsId, name: text(name, 500) || 'Unknown' }], 'discogs_id')).get(discogsId);
    if (discogsRowId) {
      await attachBandcamp(table, discogsRowId, root);
      const [linked] = check(await sb.from(table).select('id').eq('id', discogsRowId).eq('bandcamp_url', root));
      if (linked) return linked.id;
    }
  }
  // Bandcamp-only artist/label (or a Discogs row already linked elsewhere).
  const [row] = await upsertRows(
    table,
    [{ bandcamp_url: root, name: text(bandName || name, 500) || 'Unknown', image_url: text(bandImage, 1000), fetched_at: new Date().toISOString() }],
    'bandcamp_url',
    'id',
  );
  return row?.id || null;
};

const writeBandcampDiscography = async ({ ownerType, discogsId, name, bandUrl, data }) => {
  const root = bandcampRoot(data.bandUrl || bandUrl);
  if (!root) return;
  const ownerId = await bandcampOwner({ ownerType, discogsId, name, root, bandName: data.bandName, bandImage: data.bandImage });
  if (!ownerId) return;
  const ownerColumn = ownerType === 'label' ? 'label_id' : 'artist_id';
  const releases = dedupe(
    (data.releases || [])
      .map((r) => ({ ...r, item: bandcampItem(r.url), title: text(r.title, 1000) }))
      .filter((r) => r.item && r.title),
    (r) => r.item,
  );
  const [disc] = await upsertRows(
    'catalog_discographies',
    [{ [ownerColumn]: ownerId, source: 'bandcamp', total_items: releases.length, listed_items: releases.length, complete: true, listed_at: new Date().toISOString() }],
    `${ownerColumn},source`,
    'id',
  );
  if (!disc || !releases.length) return;
  const ownerName = data.bandName || name;
  const releaseIds = await stubAndResolve(
    'catalog_releases',
    releases.map((r) => ({
      bandcamp_url: r.item,
      title: r.title,
      artist_credit: text(r.artist || (ownerType === 'artist' ? ownerName : null), 1000),
      thumb_url: text(r.thumbUrl, 1000),
      is_digital: true,
    })),
    'bandcamp_url',
  );
  const linkRows = releases.filter((r) => releaseIds.has(r.item));
  if (ownerType === 'label') {
    await insertStubs('catalog_release_labels', linkRows.map((r) => ({ release_id: releaseIds.get(r.item), label_id: ownerId, catno: '' })), 'release_id,label_id,catno');
  } else {
    await insertStubs('catalog_release_artists', linkRows.map((r) => ({ release_id: releaseIds.get(r.item), artist_id: ownerId, role: 'Main' })), 'release_id,artist_id,role');
  }
  await upsertRows(
    'catalog_discography_items',
    releases.map((r, i) => ({
      discography_id: disc.id,
      item_ref: r.item,
      release_id: releaseIds.get(r.item) || null,
      title: r.title,
      artist_credit: text(r.artist, 1000),
      format: text(r.type, 300),
      thumb_url: text(r.thumbUrl, 1000),
      sort: i,
    })),
    'discography_id,item_ref',
  );
};

const writeBandcampRelease = async ({ url, title, artistCredit, data }) => {
  const item = bandcampItem(url);
  const cleanTitle = text(title, 1000);
  if (!item || !cleanTitle) return;
  const [row] = await upsertRows(
    'catalog_releases',
    [{
      bandcamp_url: item,
      title: cleanTitle,
      artist_credit: text(data.releaseArtist || artistCredit, 1000),
      release_type: item.includes('/track/') ? 'single' : 'other',
      is_digital: true,
      cover_url: text(data.artId, 1000),
      parse_version: PARSE_VERSION,
    }],
    'bandcamp_url',
    'id',
  );
  if (!row) return;
  const tracks = (data.tracks || [])
    .filter((t) => text(t.title, 1000))
    .slice(0, 1000)
    .map((t, idx) => ({
      release_id: row.id,
      idx,
      position: String(idx + 1),
      title: text(t.title, 1000),
      artist_credit: text(t.artist, 1000),
      duration_sec: durationSeconds(t.duration),
      bpm: null,
      youtube_video_id: youtubeId(t.youtubeId),
    }));
  await upsertRows('catalog_tracks', tracks, 'release_id,idx');
  await markFetched('catalog_releases', [row.id]);
};

// ───────────── Queue ─────────────

const take = (map, n = Infinity) => {
  const values = [...map.values()].slice(0, n);
  values.forEach((v) => map.delete(v.id));
  return values;
};
const hasPending = () =>
  pending.masters.size || pending.artists.size || pending.labels.size || pending.releases.size || pending.releasesSolo.length ||
  pending.listings.length || pending.bcDiscographies.length || pending.bcReleases.length;
const clearPending = () => {
  pending.masters.clear();
  pending.artists.clear();
  pending.labels.clear();
  pending.releases.clear();
  pending.releasesSolo.length = 0;
  pending.listings.length = 0;
  pending.bcDiscographies.length = 0;
  pending.bcReleases.length = 0;
};

const scheduleFlush = () => {
  if (flushTimer || flushing) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    flush();
  }, FLUSH_DELAY_MS);
};

const handleError = (error) => {
  if (SETUP_ERROR_CODES.has(error?.code)) {
    // Catalog tables not created yet (or no permission): stop trying for a
    // while instead of failing on every Discogs call.
    if (Date.now() > pausedUntil) console.info('WaxTree: catalog not available yet, pausing catalog writes:', error.message);
    pausedUntil = Date.now() + PAUSE_ON_SETUP_ERROR_MS;
    clearPending();
    return;
  }
  console.warn('WaxTree: catalog write failed (non-fatal):', error?.message || error);
};

// One value Postgres refuses (a CHECK) rejects the whole batch, so a failed
// batch is retried one release at a time: only the bad release is lost.
const writeReleaseBatch = async (batch) => {
  try {
    await writeReleases(batch);
  } catch (error) {
    if (batch.length < 2 || SETUP_ERROR_CODES.has(error?.code)) throw error;
    pending.releasesSolo.push(...batch);
  }
};

// One step per flush, in dependency order: entities before the releases and
// listings that point at them. Anything left re-schedules another flush.
const flush = async () => {
  if (flushing) return;
  flushing = true;
  try {
    const { data } = await sb.auth.getSession();
    if (!data?.session) {
      clearPending(); // catalog writes need a signed-in user (RLS)
      return;
    }
    if (pending.masters.size) await writeMasters(take(pending.masters));
    else if (pending.artists.size) await writeArtists(take(pending.artists));
    else if (pending.labels.size) await writeLabels(take(pending.labels));
    else if (pending.releases.size) await writeReleaseBatch(take(pending.releases, RELEASES_PER_BATCH));
    else if (pending.releasesSolo.length) await writeReleases([pending.releasesSolo.shift()]);
    else if (pending.listings.length) await writeListing(pending.listings.shift());
    else if (pending.bcDiscographies.length) await writeBandcampDiscography(pending.bcDiscographies.shift());
    else if (pending.bcReleases.length) await writeBandcampRelease(pending.bcReleases.shift());
  } catch (error) {
    handleError(error);
  } finally {
    flushing = false;
    if (hasPending()) scheduleFlush();
  }
};

const enqueue = (key, add) => {
  if (Date.now() < pausedUntil || written.has(key)) return;
  written.add(key);
  add();
  scheduleFlush();
};

// ───────────── Public API (called from waxTreeEngine) ─────────────

// Every Discogs response the engine receives goes through here (from dReq).
// Only the shapes the catalog stores are kept; everything else is ignored.
export const catalogObserveDiscogs = (path, params, data) => {
  try {
    if (!data || typeof data !== 'object') return;
    const p = params || {};
    let m = path.match(/^\/releases\/(\d+)$/);
    if (m && positiveId(data.id)) return enqueue(`release:${data.id}`, () => pending.releases.set(data.id, data));
    m = path.match(/^\/masters\/(\d+)$/);
    if (m && positiveId(data.id)) return enqueue(`master:${data.id}`, () => pending.masters.set(data.id, data));
    m = path.match(/^\/artists\/(\d+)$/);
    if (m && positiveId(data.id)) return enqueue(`artist:${data.id}`, () => pending.artists.set(data.id, data));
    m = path.match(/^\/labels\/(\d+)$/);
    if (m && positiveId(data.id)) return enqueue(`label:${data.id}`, () => pending.labels.set(data.id, data));
    m = path.match(/^\/(artists|labels)\/(\d+)\/releases$/);
    // Only the full year-desc listing (100 per page) the node loaders and the
    // Bandcamp cross-check use — smaller/other-order listings would scramble
    // the stored order.
    if (m && Array.isArray(data.releases) && p.sort === 'year' && p.sort_order === 'desc' && String(p.per_page) === '100') {
      const page = parseInt(p.page, 10) || 1;
      const ownerType = m[1] === 'labels' ? 'label' : 'artist';
      return enqueue(`listing:${ownerType}:${m[2]}:${page}`, () =>
        pending.listings.push({ ownerType, ownerDiscogsId: Number(m[2]), data, page, perPage: 100 }));
    }
  } catch (error) {
    console.warn('WaxTree: catalog observe failed (non-fatal):', error);
  }
};

// A Bandcamp artist/label page's release list (bc-discography response).
// discogsId only when the engine verified this page belongs to that
// Discogs artist/label; otherwise it's stored as a Bandcamp-only entity.
export const catalogObserveBandcampDiscography = ({ ownerType, discogsId = null, name, bandUrl, data }) => {
  if (!data?.resolved) return;
  const root = bandcampRoot(data.bandUrl || bandUrl);
  if (!root) return;
  // discogsId is part of the key: the same page seen first as a Bandcamp-
  // only node and later as a Discogs artist's verified page is two jobs.
  enqueue(`bcdisc:${ownerType}:${root}:${discogsId || ''}`, () =>
    pending.bcDiscographies.push({ ownerType: ownerType === 'label' ? 'label' : 'artist', discogsId, name, bandUrl, data }));
};

// One Bandcamp release's tracklist (bc-release-detail response).
export const catalogObserveBandcampRelease = ({ url, title, artistCredit, data }) => {
  const item = bandcampItem(url);
  if (!item || !data?.tracks?.length) return;
  enqueue(`bcrel:${item}`, () => pending.bcReleases.push({ url, title, artistCredit, data }));
};
