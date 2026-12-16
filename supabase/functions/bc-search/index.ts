const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};
const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

// Accept any URL with an artist/label subdomain (name.bandcamp.com/*).
// These always have a real dot before "bandcamp", unlike bandcamp.com/search which doesn't.
function isBcArtistUrl(url: string) {
  return url.includes('.bandcamp.com');
}

function norm(s: string): string {
  return (s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9\s]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

interface BcHit {
  type: string;
  name: string;
  band_name: string;
  album_name?: string;
  item_url_path: string;
}

// Bandcamp's own search index (same API the search bar on bandcamp.com
// uses) — returns structured {band_name, name, album_name} fields, which
// is what makes real verification possible instead of blindly trusting
// rank order. This was previously called with GET and query-string params;
// the real API is POST with a JSON body (search_text/search_filter/
// full_page/fan_id) — confirmed live 2026-07-30, the old call shape
// returns a MissingParamError every time, meaning this whole strategy was
// silently failing and falling straight through to unverified fallbacks.
async function bcAutocomplete(query: string): Promise<BcHit[]> {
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
}

// A structured hit only counts as a real match if the credited name
// (artist OR label — Bandcamp pages are very often filed under the label,
// not the artist, especially for smaller/underground acts) AND the
// release/track title both correspond to what was actually searched for.
// This is what stops "first autocomplete suggestion" from silently
// standing in for "the right page" — confirmed live: unverified, a query
// with no genuine match can still return SOME plausible-looking result.
function verifyHit(hit: BcHit, wantNames: string[], wantTitle: string): boolean {
  const bandN = norm(hit.band_name);
  // Same empty-string trap as titleMatch/albumMatch below, just never
  // guarded here: w.includes('') is ALWAYS true, so a hit with no
  // band_name at all (confirmed live 2026-08-31 — Bandcamp's own
  // autocomplete returns this for at least one hit type, e.g. searching a
  // bare label name can surface a "band" result whose own name lands in
  // `name`, not `band_name`) silently verified against ANY wantNames,
  // regardless of actual identity. This is what let resolveBandcampCatalogUrl's
  // bare-label-name sample search for "Fides Records" accept a
  // completely disconnected result.
  const nameOk = !!bandN && wantNames.some((w) => w && (bandN.includes(w) || w.includes(bandN)));
  if (!nameOk) return false;
  if (!wantTitle) return true; // artist/label-only search, no title to check
  // Guard each side against being empty before using it in .includes() —
  // "anything".includes("") is always true in JS, so an album-less hit
  // (the common case: only track-type hits carry album_name) would
  // otherwise pass via the empty albumN side no matter what the real
  // title said. Caught by an offline test before shipping: a hit for a
  // genuinely different release ("A Completely Different EP") verified
  // as a false positive against "Cause & Effect" purely because
  // album_name was undefined.
  const titleN = norm(hit.name);
  const albumN = norm(hit.album_name || '');
  const titleMatch = !!titleN && (titleN.includes(wantTitle) || wantTitle.includes(titleN));
  const albumMatch = !!albumN && (albumN.includes(wantTitle) || wantTitle.includes(albumN));
  return titleMatch || albumMatch;
}

// Bandcamp album/track pages consistently title themselves
// "{Release/Track Title} | {Artist} | {Label}" (confirmed live 2026-07-30
// against real release and track pages) — a single page fetch is enough
// to verify ANY candidate URL against both the credited name and the
// title, regardless of which strategy found it. This is what lets the
// otherwise-unverifiable Google/DuckDuckGo fallbacks still be trusted
// before redirecting, instead of forwarding whatever they happened to
// rank first.
async function verifyPageTitle(url: string, wantNames: string[], wantTitle: string): Promise<boolean> {
  try {
    const res = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'text/html' } });
    if (!res.ok) return false;
    const html = await res.text();
    const m = html.match(/<title>([^<]*)<\/title>/i);
    if (!m) return false;
    const pageTitleN = norm(m[1]);
    const nameOk = wantNames.some((w) => w && pageTitleN.includes(w));
    if (!nameOk) return false;
    return !wantTitle || pageTitleN.includes(wantTitle);
  } catch {
    return false;
  }
}

// Google search via Serper.dev — returns organic result links in order.
async function googleSearch(q: string, serperKey: string): Promise<string | null> {
  try {
    const res = await fetch('https://google.serper.dev/search', {
      method: 'POST',
      headers: {
        'X-API-KEY': serperKey,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify({ q, num: 10, hl: 'en' }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const organic: Array<{ link?: string }> = data?.organic || [];
    for (const r of organic) {
      if (r.link && isBcArtistUrl(r.link)) return r.link;
    }
    return null;
  } catch {
    return null;
  }
}

// DuckDuckGo HTML search — fallback when autocomplete and Google both fail.
async function ddgSearch(q: string): Promise<string | null> {
  try {
    const ddgUrl = `https://html.duckduckgo.com/html/?q=${encodeURIComponent(q)}`;
    const res = await fetch(ddgUrl, {
      headers: { 'User-Agent': UA, Accept: 'text/html', 'Accept-Language': 'en-US,en;q=0.9' },
    });
    if (!res.ok) return null;
    const html = await res.text();
    const re = /uddg=([^&"#\s]+)/gi;
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      try {
        const decoded = decodeURIComponent(m[1]).split('?')[0].split('#')[0];
        if (isBcArtistUrl(decoded)) return decoded;
      } catch { /* bad encoding */ }
    }
    return null;
  } catch {
    return null;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });

  try {
    const { artist, label, title, release, knownBandUrl } = await req.json();
    if (!artist?.trim() && !label?.trim()) return respond({ tracks: [], error: 'artist or label required' }, 400);

    const debug: string[] = [];
    const artistName = (artist || '').trim();
    const labelName = (label || '').trim();
    const keyword = (release || title || '').trim();
    const artistN = norm(artistName);
    const labelN = norm(labelName);
    const keywordN = norm(keyword);
    // "Various"/"Various Artists" is Discogs' own placeholder credit for
    // compilations — it identifies NOTHING, yet verifyHit's nameOk check
    // would happily accept it as a match against ANY "Various Artists"
    // release on Bandcamp, from any unrelated label. Confirmed live
    // 2026-08-31: resolveBandcampCatalogUrl sampling Fides Records' own
    // "X1"/"X2" various-artists compilations this way got TWO independently
    // "verified" hits agreeing on flexoutaudio.bandcamp.com — a completely
    // different label's own "X1"/"X2" series — which was then trusted as
    // Fides Records' real Bandcamp catalog. Stripping it here means a
    // various-artists query relies solely on the label name (still a real,
    // specific identifier) to verify, same as it should.
    const isGenericName = (n: string) => n === 'various' || n === 'variousartists' || n === 'va';
    const wantNames = [artistN, labelN].filter((n) => n && !isGenericName(n));
    // Discogs' own artist/label "urls" field, when WaxTree has it — see
    // bc-discography's own comment on the same addition. A generic name
    // ("Mosaic") has no way to be disambiguated by name-matching alone;
    // knowing the real domain up front fixes that at its root instead of
    // hoping a stricter text match happens to land right.
    const knownDomain = typeof knownBandUrl === 'string' ? (knownBandUrl.match(/^https?:\/\/([^/]+\.bandcamp\.com)/i)?.[1] || null) : null;
    // /music (Bandcamp's own full-discography index for every artist/
    // label page) rather than the bare domain root — the root is
    // whatever their most recently featured release happens to be, not
    // necessarily a useful landing page, while /music always lists
    // everything. Same reasoning applies below wherever this function
    // resolves to "their page" rather than one confirmed specific release.
    if (knownDomain && !keyword) {
      debug.push(`knownBandUrl: https://${knownDomain}/music`);
      return respond({ tracks: [{ url: `https://${knownDomain}/music`, title: null, artist: null, album: null, released: null, thumb: null }], debug });
    }

    // Enriched with real title/artist/album whenever the match came from a
    // structured bcAutocomplete hit (the common case now that strategy 1/2
    // actually work) — previously always null regardless of match quality,
    // which is why the BANDCAMP section on artist/label pages showed rows
    // with blank titles.
    const push = (url: string, hit?: BcHit) => [{
      url,
      title: hit?.name ?? null,
      artist: hit?.band_name ?? null,
      album: hit?.album_name ?? null,
      released: null,
      thumb: null,
    }];

    // A known domain doesn't just skip name-matching (see the no-keyword
    // shortcut above) — it also gates every remaining strategy below: a
    // candidate is only trusted if it's actually ON that domain, name
    // match or not. Without this, a generic name like "Mosaic" could still
    // pass verifyHit against the wrong "Mosaic" entirely even with the
    // real domain known.
    const onKnownDomain = (path: string) => !knownDomain || path.includes(knownDomain);

    // A trailing standalone number in the title can trip up Bandcamp's
    // own search the same way it tripped up Hard Wax's (see hardwax-
    // match's own "Basic Channel Q 1.1" comment) — confirmed live
    // 2026-09-04: "Steve O'Sullivan Dimensions 1" returns zero
    // autocomplete results outright, while "Steve O'Sullivan Dimensions"
    // alone finds the exact right album immediately (Discogs' own title
    // carries a volume/edition number Bandcamp's listing just doesn't).
    // Retried only when the exact-title query found nothing verified —
    // and the retry's own verifyHit call checks against the STRIPPED
    // title too, not the original, so this never loosens what counts as
    // a real match, just what query text gets there.
    const stripTrailingNumber = (s: string) => s.replace(/\s+\d+$/, '').trim();
    const keywordStripped = stripTrailingNumber(keyword);
    const keywordStrippedN = norm(keywordStripped);
    async function bcKeywordSearch(namePart: string, label: string): Promise<BcHit | null> {
      const hits = await bcAutocomplete(`${namePart} ${keyword}`);
      const hit = hits.find((h) => verifyHit(h, wantNames, keywordN) && onKnownDomain(h.item_url_path));
      if (hit) { debug.push(`bc(${label}): ${hit.item_url_path}`); return hit; }
      if (keywordStripped && keywordStripped !== keyword) {
        const hits2 = await bcAutocomplete(`${namePart} ${keywordStripped}`);
        const hit2 = hits2.find((h) => verifyHit(h, wantNames, keywordStrippedN) && onKnownDomain(h.item_url_path));
        if (hit2) { debug.push(`bc(${label}, stripped "${keywordStripped}"): ${hit2.item_url_path}`); return hit2; }
      }
      debug.push(`bc(${label}): no verified match`);
      return null;
    }

    // Strategy 1: Bandcamp's own search, artist + release/track title.
    if (artistName && keyword) {
      const hit = await bcKeywordSearch(artistName, 'artist+kw');
      if (hit) return respond({ tracks: push(hit.item_url_path, hit), debug });
    }

    // Strategy 2: label + release/track title — Bandcamp is very often
    // organized by label rather than by artist, especially for
    // underground/independent releases, so this catches real matches
    // strategy 1 alone would miss.
    if (labelName && keyword) {
      const hit = await bcKeywordSearch(labelName, 'label+kw');
      if (hit) return respond({ tracks: push(hit.item_url_path, hit), debug });
    }

    // Strategy 3/4: artist/label alone — lands on their own Bandcamp page
    // rather than the specific release. Only meaningful when there was no
    // keyword to begin with (fetchBandcamp's own artist-only bulk-catalog
    // call, see waxTreeEngine.jsx) — confirmed live 2026-09-04: with a
    // keyword present (getBandcampDirect checking one SPECIFIC release,
    // e.g. Steve O'Sullivan's "Classic Cuts", which genuinely isn't on
    // Bandcamp at all), strategies 1/2 correctly came back unverified, but
    // this one still ran anyway and "verified" successfully against
    // Steve's own Bandcamp page landing on a COMPLETELY DIFFERENT album
    // ("Reconstructed") — silently substituting "this artist has SOME
    // Bandcamp presence" for "this release is on Bandcamp", exactly the
    // kind of confident-but-wrong result the whole verifyHit design exists
    // to prevent. A keyword present but unverified by strategies 1/2 means
    // the specific thing being asked about isn't there — that has to stay
    // a genuine miss, not fall back to whatever else the name turns up.
    // Autocomplete's own hit lands on whatever specific release Bandcamp
    // ranked first — not a useful "their page" destination on its own —
    // same /music-over-bare-domain reasoning as the knownDomain shortcut
    // above, just extracted from the verified hit's own URL instead of
    // an already-known one.
    const toMusicPage = (url: string): string => {
      const domain = url.match(/^https?:\/\/([^/]+\.bandcamp\.com)/i)?.[1];
      return domain ? `https://${domain}/music` : url;
    };
    if (!keyword) {
      if (artistName) {
        const hits = await bcAutocomplete(artistName);
        const hit = hits.find((h) => verifyHit(h, wantNames, '') && onKnownDomain(h.item_url_path));
        debug.push(`bc(artist): ${hit?.item_url_path || 'no verified match'}`);
        if (hit) return respond({ tracks: push(toMusicPage(hit.item_url_path), hit), debug });
      }
      if (labelName) {
        const hits = await bcAutocomplete(labelName);
        const hit = hits.find((h) => verifyHit(h, wantNames, '') && onKnownDomain(h.item_url_path));
        debug.push(`bc(label): ${hit?.item_url_path || 'no verified match'}`);
        if (hit) return respond({ tracks: push(toMusicPage(hit.item_url_path), hit), debug });
      }
    }

    // Strategy 5/6: external search engines don't return structured
    // band/title fields, so a candidate URL from here gets ONE extra page
    // fetch to verify its own <title> tag before being trusted — Bandcamp
    // pages consistently title themselves "Title | Artist | Label".
    // Without this, these were the strategies most likely to redirect to
    // an unrelated page: rank order alone is not correspondence.
    const siteScope = knownDomain || 'bandcamp.com';
    const serperKey = Deno.env.get('SERPER_API_KEY') || '';
    if (keyword && serperKey) {
      const q = `${artistName || labelName} ${keyword} site:${siteScope}`;
      const url = await googleSearch(q, serperKey);
      const ok = url ? (onKnownDomain(url) && await verifyPageTitle(url, wantNames, keywordN)) : false;
      debug.push(`google(kw): ${url || 'null'} verified=${ok}`);
      if (url && ok) return respond({ tracks: push(url), debug });
    }
    // Same keyword gate as strategy 3/4 above, same reason: a name-only
    // verification can't tell "this artist's own page" apart from "the
    // specific release being asked about", so it only runs when there
    // genuinely was no title to check in the first place.
    if (!keyword && serperKey) {
      const q = `${artistName || labelName} site:${siteScope}`;
      const url = await googleSearch(q, serperKey);
      const ok = url ? (onKnownDomain(url) && await verifyPageTitle(url, wantNames, '')) : false;
      debug.push(`google(name): ${url || 'null'} verified=${ok}`);
      if (url && ok) return respond({ tracks: push(toMusicPage(url)), debug });
    }
    const ddgQ = keyword ? `${artistName || labelName} ${keyword} bandcamp` : `${artistName || labelName} bandcamp`;
    const ddgUrl = await ddgSearch(ddgQ);
    const ddgOk = ddgUrl ? (onKnownDomain(ddgUrl) && await verifyPageTitle(ddgUrl, wantNames, keywordN)) : false;
    debug.push(`ddg: ${ddgUrl || 'null'} verified=${ddgOk}`);
    if (ddgUrl && ddgOk) return respond({ tracks: push(ddgUrl), debug });

    debug.push('no verified match — caller falls back to a plain bandcamp.com search');
    return respond({ tracks: [], debug });
  } catch (err) {
    return respond({ tracks: [], error: err instanceof Error ? err.message : String(err) });
  }
});
