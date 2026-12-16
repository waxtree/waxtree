// Finds the Beatport page of ONE specific release, for the release card's
// Beatport button. v2 of bp-search.
//
// beatport.com sits behind Cloudflare's bot check, so a candidate page
// can't be fetched to confirm it. v1 therefore trusted the first
// /release/ or /track/ link a search engine returned: for a vinyl-only
// release that is simply some OTHER release by the same artist, and the
// button landed there looking confirmed. v2 checks every result without
// fetching it: the URL slug is the release's own title
// (/release/demiurge-ep/4012345), and the search result's title and
// snippet name its artists and label. Both have to match; unverified
// stays a miss and the caller opens a Beatport search for "artist title".
//
// When the release title finds nothing (it often doesn't for titles
// Beatport spells differently, "侍栽培一"), "artist + one of its track
// titles" usually lands on that track's page, which leads into the EP
// (suggested by the user 2026-12-17, Brendon Moeller on Saibai).
import { cleanName, isDistinctiveTitle, isGenericName, nameMatches, titleMatches } from '../_shared/storeMatch.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

type Candidate = { url: string; text: string };
type Wanted = { title: string; names: string[]; catno: string; tracks: string[] };

// beatport.com/release/<slug>/<id>, also under a language prefix (/de/release/...).
const BEATPORT_PAGE = /^https?:\/\/(?:www\.)?beatport\.com\/(?:[a-z]{2}\/)?(release|track)\/([^/?#]+)\/\d+/i;

const decodeEntities = (value: string): string => value
  .replace(/&amp;/g, '&').replace(/&#39;|&#x27;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

// Best first: the release page itself (slug = release title), then a
// title track's page, then the page of one of the release's own tracks.
// Every one of them must also name the artist or label.
const pickCandidate = (candidates: Candidate[], wanted: Wanted): string | null => {
  const context = { names: wanted.names, catno: wanted.catno };
  const rank = (kind: string, slugTitle: string): number => {
    if (titleMatches(wanted.title, slugTitle, context)) return kind === 'release' ? 0 : 1;
    if (kind === 'track' && wanted.tracks.some(track => titleMatches(track, slugTitle, context))) return 2;
    return -1;
  };
  const verified = candidates.flatMap(candidate => {
    const page = candidate.url.match(BEATPORT_PAGE);
    if (!page || !nameMatches(candidate.text, wanted.names)) return [];
    let slugTitle = page[2];
    try { slugTitle = decodeURIComponent(page[2]); } catch { /* keep it encoded */ }
    const score = rank(page[1].toLowerCase(), slugTitle.replace(/-/g, ' '));
    return score < 0 ? [] : [{ url: candidate.url.split(/[?#]/)[0], score }];
  });
  return verified.sort((a, b) => a.score - b.score)[0]?.url || null;
};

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
    return ((data?.organic || []) as Array<{ link?: string; title?: string; snippet?: string }>)
      .filter(result => result.link)
      .map(result => ({ url: result.link as string, text: `${result.title || ''} ${result.snippet || ''}` }));
  } catch {
    return [];
  }
};

// DuckDuckGo's HTML results: link, title and snippet of each result.
const ddgSearch = async (query: string): Promise<Candidate[]> => {
  try {
    const res = await fetch(`https://html.duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
      headers: { 'User-Agent': UA, Accept: 'text/html', 'Accept-Language': 'en-US,en;q=0.9' },
    });
    if (!res.ok) return [];
    const html = await res.text();
    const blocks = html.split(/<div[^>]+class="[^"]*\bresult\b[^"]*"/i).slice(1);
    return blocks.flatMap(block => {
      const link = block.match(/class="result__a"[^>]+href="[^"]*uddg=([^&"]+)/i) || block.match(/href="[^"]*uddg=([^&"]+)[^"]*"[^>]*class="result__a"/i);
      if (!link) return [];
      try {
        const text = decodeEntities(block.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' '));
        return [{ url: decodeURIComponent(link[1]), text }];
      } catch {
        return [];
      }
    });
  } catch {
    return [];
  }
};

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  try {
    const { artist, label, title, catno, tracks } = await req.json();
    const artistName = isGenericName(artist || '') ? '' : cleanName(artist || '');
    const labelName = cleanName(label || '');
    const releaseTitle = (title || '').trim();
    if (!releaseTitle || (!artistName && !labelName)) return respond({ tracks: [], error: 'title and artist or label required' }, 400);

    const trackTitles = Array.isArray(tracks) ? tracks.filter((track): track is string => typeof track === 'string' && !!track.trim()) : [];
    const wanted: Wanted = { title: releaseTitle, names: [artistName, labelName].filter(Boolean), catno: (catno || '').trim(), tracks: trackTitles };
    const debug: string[] = [];
    const found = (url: string) => respond({ tracks: [{ url, title: null, artist: null, album: null, released: null, thumb: null }], debug });

    // Serper is paid: three queries at most, and the caller caches the
    // result for 30 days per release. Release title by the artist first,
    // then one distinctive track title, then the release title by label.
    const primary = artistName || labelName;
    const track = trackTitles.find(isDistinctiveTitle);
    const queries = [...new Set([
      `${primary} ${releaseTitle}`,
      track && `${primary} ${track}`,
      labelName && labelName !== primary && `${labelName} ${releaseTitle}`,
    ].filter((query): query is string => !!query))];
    const serperKey = Deno.env.get('SERPER_API_KEY') || '';
    if (serperKey) {
      for (const query of queries) {
        const url = pickCandidate(await serperSearch(`${query} site:beatport.com`, serperKey, debug), wanted);
        debug.push(`google "${query}": ${url || 'no match'}`);
        if (url) return found(url);
      }
    }

    const ddgUrl = pickCandidate(await ddgSearch(`${artistName || labelName} ${releaseTitle} beatport`), wanted);
    debug.push(`ddg: ${ddgUrl || 'no match'}`);
    if (ddgUrl) return found(ddgUrl);

    return respond({ tracks: [], debug });
  } catch (err) {
    return respond({ tracks: [], error: err instanceof Error ? err.message : String(err) });
  }
});
