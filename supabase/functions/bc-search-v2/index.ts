// Finds the Bandcamp page of ONE specific release, for the release card's
// Bandcamp button. v2 of bc-search's release path (bc-search itself still
// serves the artist-page and catalog-resolution callers, unchanged).
//
// What v2 fixes, all seen on real releases:
// - Bandcamp album names carry the catalog number and the artist
//   ("Demiurge - SLPFNK030", "Steve O'Sullivan - Dimensions"): matched by
//   word sets now, see _shared/storeMatch.ts.
// - A label's page credits each release to its track artists, so a
//   various-artists release on fidesrecords.bandcamp.com never matched
//   "Fides Records": the page's own domain now counts as its name.
// - An album page wins over one of its tracks.
// - Every search-engine result is checked, not only the first one.
// Unverified stays a miss: the caller then opens a Bandcamp search for
// "artist title", never a confident wrong page.
import { cleanName, domainMatches, isGenericName, nameMatches, queryVariants, titleMatches } from '../_shared/storeMatch.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
// Bandcamp's autocomplete is free but per-release and proactive (one call
// per release card shown), so the number of queries stays bounded.
const MAX_AUTOCOMPLETE_CALLS = 5;
const MAX_PAGE_CHECKS = 3;

type BcHit = { type: string; name: string; band_name: string; album_name?: string; item_url_path: string };
type Wanted = { title: string; names: string[]; catno: string; knownHost: string | null };

const hostOf = (url: string): string => {
  try { return new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; }
};

// A Bandcamp album/track page: on a bandcamp.com storefront, or on the
// artist's own custom domain when Discogs lists it.
const isReleasePage = (url: string, wanted: Wanted): boolean => {
  const host = hostOf(url);
  return /^https?:\/\/[^/]+\/(album|track)\//i.test(url) && ((host.endsWith('.bandcamp.com') && host !== 'bandcamp.com') || host === wanted.knownHost);
};

const bcAutocomplete = async (query: string): Promise<BcHit[]> => {
  try {
    const res = await fetch('https://bandcamp.com/api/bcsearch_public_api/1/autocomplete_elastic', {
      method: 'POST',
      headers: { 'User-Agent': UA, 'Content-Type': 'application/json', Accept: 'application/json', Referer: 'https://bandcamp.com/' },
      body: JSON.stringify({ search_text: query, search_filter: '', full_page: false, fan_id: null }),
    });
    if (!res.ok) return [];
    const data = await res.json();
    return (data?.auto?.results || []) as BcHit[];
  } catch {
    return [];
  }
};

// Who the page belongs to: the credit, the storefront's own domain, or the
// artist/label's own Bandcamp domain as Discogs lists it.
const ownerMatches = (credit: string, url: string, wanted: Wanted): boolean =>
  (!!wanted.knownHost && hostOf(url) === wanted.knownHost) || nameMatches(credit, wanted.names) || domainMatches(url, wanted.names);

const context = (wanted: Wanted) => ({ names: wanted.names, catno: wanted.catno });

// An album hit is the release itself; a track hit counts through the
// album it sits on, or through its own name (a title track, a single, or
// a queue row that searches for one track).
const hitMatches = (hit: BcHit, wanted: Wanted): boolean => {
  if (!hit.item_url_path || !ownerMatches(hit.band_name, hit.item_url_path, wanted)) return false;
  if (hit.type === 'a') return titleMatches(wanted.title, hit.name, context(wanted));
  if (hit.type !== 't') return false;
  return (!!hit.album_name && titleMatches(wanted.title, hit.album_name, context(wanted))) || titleMatches(wanted.title, hit.name, context(wanted));
};

const pickHit = (hits: BcHit[], wanted: Wanted): BcHit | null => {
  const matching = hits.filter(hit => hitMatches(hit, wanted));
  return matching.find(hit => hit.type === 'a') || matching[0] || null;
};

// Bandcamp pages title themselves "Title | Artist" (album/track pages),
// search engines show the same string as the result title.
const pageTitleMatches = (pageTitle: string, url: string, wanted: Wanted): boolean => {
  const [title, ...credits] = pageTitle.split(/\s+\|\s+/);
  if (!titleMatches(wanted.title, title, context(wanted))) return false;
  return credits.some(credit => ownerMatches(credit, url, wanted)) || ownerMatches('', url, wanted);
};

const decodeEntities = (value: string): string => value
  .replace(/&amp;/g, '&').replace(/&#39;|&#x27;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

const fetchPageTitle = async (url: string): Promise<string | null> => {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html' } });
    if (!res.ok) return null;
    const match = (await res.text()).match(/<title>([^<]*)<\/title>/i);
    return match ? decodeEntities(match[1].trim()) : null;
  } catch {
    return null;
  }
};

type Candidate = { url: string; title: string };

// Pushes Serper's HTTP status on failure, so a dead key or spent credits
// shows up in the debug trail instead of looking like "no match".
const serperSearch = async (query: string, key: string, debug: string[]): Promise<Candidate[]> => {
  try {
    const res = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: { 'X-API-KEY': key, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ q: query, num: 10, hl: 'en' }),
    });
    if (!res.ok) { debug.push(`serper HTTP ${res.status}`); return []; }
    const data = await res.json();
    return ((data?.organic || []) as Array<{ link?: string; title?: string }>).filter(result => result.link).map(result => ({ url: result.link as string, title: result.title || '' }));
  } catch {
    return [];
  }
};

const ddgSearch = async (query: string): Promise<Candidate[]> => {
  try {
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
      headers: { 'User-Agent': UA, Accept: 'text/html', 'Accept-Language': 'en-US,en;q=0.9' },
    });
    if (!res.ok) return [];
    const html = await res.text();
    const candidates: Candidate[] = [];
    for (const match of html.matchAll(/<a[^>]+class="result__a"[^>]+href="[^"]*uddg=([^&"]+)[^"]*"[^>]*>([\s\S]*?)<\/a>/gi)) {
      try {
        candidates.push({ url: decodeURIComponent(match[1]).split(/[?#]/)[0], title: decodeEntities(match[2].replace(/<[^>]+>/g, '').trim()) });
      } catch { /* bad encoding */ }
    }
    return candidates;
  } catch {
    return [];
  }
};

// Search-engine results: the result title is checked first (free); when it
// is cut short or doesn't verify, the page's own <title> gets one fetch,
// for the first few release pages only.
const verifyCandidates = async (candidates: Candidate[], wanted: Wanted, debug: string[]): Promise<string | null> => {
  const pages = candidates.filter(candidate => isReleasePage(candidate.url, wanted))
    .sort((a, b) => Number(/\/album\//.test(b.url)) - Number(/\/album\//.test(a.url)));
  const byResultTitle = pages.find(candidate => pageTitleMatches(candidate.title, candidate.url, wanted));
  if (byResultTitle) return byResultTitle.url;
  for (const candidate of pages.slice(0, MAX_PAGE_CHECKS)) {
    const pageTitle = await fetchPageTitle(candidate.url);
    const ok = !!pageTitle && pageTitleMatches(pageTitle, candidate.url, wanted);
    debug.push(`page ${candidate.url}: ${ok}`);
    if (ok) return candidate.url;
  }
  return null;
};

const found = (url: string, hit?: BcHit) => [{ url, title: hit?.name ?? null, artist: hit?.band_name ?? null, album: hit?.album_name ?? null, released: null, thumb: null }];

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  try {
    const { artist, label, title, catno, knownBandUrl } = await req.json();
    const artistName = isGenericName(artist || '') ? '' : cleanName(artist || '');
    const labelName = cleanName(label || '');
    const releaseTitle = (title || '').trim();
    if (!releaseTitle || (!artistName && !labelName)) return respond({ tracks: [], error: 'title and artist or label required' }, 400);

    const wanted: Wanted = {
      title: releaseTitle,
      names: [artistName, labelName].filter(Boolean),
      catno: (catno || '').trim(),
      knownHost: typeof knownBandUrl === 'string' && knownBandUrl ? hostOf(knownBandUrl) || null : null,
    };
    const debug: string[] = [];

    // 1. Bandcamp's own search: name + title, then the looser spellings of
    // the title, then the catalog number. The match rule never loosens,
    // only the query text does.
    const [exactTitle, ...looserTitles] = queryVariants(releaseTitle);
    const withNames = (variant: string) => [artistName && `${artistName} ${variant}`, labelName && `${labelName} ${variant}`];
    const queries = [...new Set([
      ...withNames(exactTitle),
      wanted.catno.length >= 3 && wanted.catno,
      ...looserTitles.flatMap(withNames),
      releaseTitle.length >= 4 && releaseTitle,
    ].filter((query): query is string => !!query))].slice(0, MAX_AUTOCOMPLETE_CALLS);
    for (const query of queries) {
      const hit = pickHit(await bcAutocomplete(query), wanted);
      debug.push(`bc "${query}": ${hit?.item_url_path || 'no match'}`);
      if (hit) return respond({ tracks: found(hit.item_url_path, hit), debug });
    }

    // 2. Search engines, every result checked.
    // site:bandcamp.com, not the artist's own domain: the release may sit
    // on the label's storefront instead.
    const name = artistName || labelName;
    const serperKey = Deno.env.get('SERPER_API_KEY') || '';
    if (serperKey) {
      const url = await verifyCandidates(await serperSearch(`${name} ${releaseTitle} site:bandcamp.com`, serperKey, debug), wanted, debug);
      debug.push(`google: ${url || 'no match'}`);
      if (url) return respond({ tracks: found(url), debug });
    }
    const ddgUrl = await verifyCandidates(await ddgSearch(`${name} ${releaseTitle} bandcamp`), wanted, debug);
    debug.push(`ddg: ${ddgUrl || 'no match'}`);
    if (ddgUrl) return respond({ tracks: found(ddgUrl), debug });

    return respond({ tracks: [], debug });
  } catch (err) {
    return respond({ tracks: [], error: err instanceof Error ? err.message : String(err) });
  }
});
