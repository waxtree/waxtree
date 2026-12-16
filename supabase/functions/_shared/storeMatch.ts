// Shared matching for the store-link searches (bc-search-v2, bp-search-v2):
// "is this Bandcamp/Beatport page the release Discogs describes?".
//
// Store pages word the same release differently from Discogs: Bandcamp
// album names often carry the catalog number and the artist ("Demiurge -
// SLPFNK030", "Steve O'Sullivan - Dimensions", "X6 [FIDESX6]"), an EP may
// drop its "EP", "&" may be "and". The old substring check missed those
// and, the other way round, accepted near-misses ("Night Drive" inside
// "Night Drive Remixes"). Matching here is by word sets: every word of the
// wanted title must be on the page, and every extra word on the page must
// be harmless (a noise word, the artist/label name, the catalog number).

// Words that never tell two releases apart.
const NOISE = new Set([
  'a', 'an', 'the', 'ep', 'lp', 'single', 'album', 'vinyl', '12', '12inch', 'inch', 'mini',
  'vol', 'volume', 'pt', 'part', 'no', 'edition', 'remastered', 'remaster', 'reissue', 'repress',
  'deluxe', 'limited', 'ltd', 'bonus', 'digital', 'original', 'mix', 'release',
]);

// A bracketed part starting with one of these just lists contents or
// guests ("(incl. X Remix)", "[feat. Y]"), it doesn't name the release.
const CONTENT_NOTE = /[([]\s*(incl|including|includes|feat|ft|featuring|with|w\/)\b[^)\]]*[)\]]/gi;

const ROMAN: Record<string, string> = { ii: '2', iii: '3', iv: '4', v: '5', vi: '6', vii: '7', viii: '8', ix: '9', x: '10' };
const NUMBERED = new Set(['vol', 'volume', 'pt', 'part', 'chapter', 'no']);

// Letters of any script are kept: a Japanese or Chinese title ("侍栽培一")
// used to be stripped to nothing, which then "matched" any other title
// that was stripped to nothing.
export const norm = (value: string): string => (value || '')
  .toLowerCase()
  .normalize('NFKD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/['’`]/g, '')
  .replace(/&/g, ' and ')
  .replace(/[^\p{L}\p{N}]+/gu, ' ')
  .trim();

const compact = (value: string): string => norm(value).replace(/ /g, '');

// "Maurizio (2)" is Discogs' own disambiguation, "Artist*" a name variation.
export const cleanName = (name: string): string => (name || '').replace(/\s*\(\d+\)\s*$/, '').replace(/\*+$/, '').trim();

const GENERIC_NAMES = new Set(['various', 'variousartists', 'va', 'unknownartist']);
export const isGenericName = (name: string): boolean => GENERIC_NAMES.has(compact(name));

// Roman numerals count as numbers ("Vol. II" = "Vol. 2"); a lone "i" only
// after vol/part, so the pronoun stays a word.
const words = (value: string): string[] => norm(value).split(' ').filter(Boolean)
  .map((word, index, list) => {
    if (ROMAN[word]) return ROMAN[word];
    if (word === 'i' && NUMBERED.has(list[index - 1])) return '1';
    return word;
  });

const significant = (value: string): string[] => words(value).filter(word => !NOISE.has(word));

// "SLPFNK030", "FIDESX6", "BC07": letters and digits run together.
const looksLikeCatno = (word: string): boolean => word.length >= 4 && /[a-z]/.test(word) && /\d/.test(word);

const GENERIC_TRACK_TITLES = new Set(['intro', 'outro', 'interlude', 'untitled', 'dub', 'version', 'instrumental', 'reprise', 'edit', 'remix', 'mix']);

// A track title that identifies its release well enough to search for it:
// "Broken Time Machine" does, "Intro" or "Dub" doesn't.
export const isDistinctiveTitle = (title: string): boolean => {
  const meaningful = significant(title).filter(word => !GENERIC_TRACK_TITLES.has(word) && !/^\d+$/.test(word));
  return meaningful.length >= 2 || (meaningful.length === 1 && meaningful[0].length >= 6);
};

export type MatchContext = { names?: string[]; catno?: string };

// True when `found` (a store's own title for a page) names the same
// release as `wanted` (the Discogs title).
export const titleMatches = (wanted: string, found: string, context: MatchContext = {}): boolean => {
  if (!wanted || !found) return false;
  const want = significant(wanted);
  const cleaned = found.replace(CONTENT_NOTE, ' ');
  // A title made only of noise words ("EP", "Untitled LP") is compared as is.
  if (!want.length) return !!compact(wanted) && (compact(wanted) === compact(cleaned) || compact(wanted) === compact(found));
  const got = significant(cleaned);
  const allowed = new Set((context.names || []).flatMap(words));
  const catno = compact(context.catno || '');
  const sameRelease = (wantWords: string[]) => {
    const gotSet = new Set(got);
    const wantSet = new Set(wantWords);
    return wantWords.every(word => gotSet.has(word))
      && got.every(word => wantSet.has(word) || allowed.has(word) || looksLikeCatno(word) || (catno.length >= 3 && word.length >= 2 && catno.includes(word)));
  };
  if (sameRelease(want)) return true;
  // Discogs numbers a first volume the store leaves bare ("Dimensions 1" →
  // "Dimensions"): a trailing number may be missing, but only when the
  // store's title has no number of its own ("Dimensions 2" stays a miss).
  const isNumber = (word: string) => /^\d+$/.test(word);
  return want.length > 1 && isNumber(want[want.length - 1]) && !got.some(isNumber) && sameRelease(want.slice(0, -1));
};

// Splits a credit like "Malin Genie, Frits Wentink" or "A & B" into names.
const splitCredit = (credit: string): string[] => credit
  .split(/\s*(?:,|&|\/|\+|\band\b|\bx\b|\bvs\.?|\bfeat\.?|\bft\.?|\bwith\b)\s*/i)
  .map(part => part.trim())
  .filter(Boolean);

const wordSet = (value: string): Set<string> => new Set(words(value).filter(word => word !== 'the'));
const isSubset = (small: Set<string>, big: Set<string>): boolean => small.size > 0 && [...small].every(word => big.has(word));

// True when a store's credit ("Malin Genie & Frits Wentink") names one of
// the wanted artists/labels.
export const nameMatches = (credit: string, wantedNames: string[]): boolean => {
  if (!credit) return false;
  const creditWords = wordSet(credit);
  const creditParts = splitCredit(credit).map(wordSet);
  return wantedNames.some(name => {
    const wanted = wordSet(name);
    if (!wanted.size) return false;
    // The wanted name is inside the credit (a collab, "Steve O'Sullivan & Soela").
    if (isSubset(wanted, creditWords)) return true;
    // The credit is one of the wanted name's own parts ("Malin Genie" for "Malin Genie, Frits Wentink").
    return splitCredit(name).map(wordSet).some(part => creditParts.some(creditPart => creditPart.size === part.size && isSubset(part, creditPart)));
  });
};

// Words a storefront domain adds to its owner's name.
const DOMAIN_SUFFIXES = ['records', 'recordings', 'music', 'label', 'official', 'rec', 'audio', 'sound', 'sounds'];

// The page's own "who": the subdomain of name.bandcamp.com, or the custom
// domain (malingenie.net). Bandcamp files a label's releases under the
// track artists' names, so for a label the domain is the only place its
// name shows up ("fidesrecords.bandcamp.com" for Fides Records).
export const domainMatches = (url: string, wantedNames: string[]): boolean => {
  let host = '';
  try { host = new URL(url).hostname.toLowerCase().replace(/^www\./, ''); } catch { return false; }
  const owner = host.endsWith('.bandcamp.com') ? host.slice(0, -'.bandcamp.com'.length) : host.split('.')[0];
  if (!owner || owner === 'bandcamp') return false;
  return wantedNames.some(name => {
    const wanted = compact(name);
    if (wanted.length < 3) return false;
    if (owner === wanted) return true;
    const bare = DOMAIN_SUFFIXES.reduce((value, suffix) => (value.endsWith(suffix) && value.length > suffix.length + 2 ? value.slice(0, -suffix.length) : value), wanted);
    if (owner === bare) return true;
    if (DOMAIN_SUFFIXES.some(suffix => owner === `${bare}${suffix}`)) return true;
    // "steveosullivanlondon" for Steve O'Sullivan: a long name plus a tag.
    return wanted.length >= 6 && owner.startsWith(wanted) && owner.length - wanted.length <= 8;
  });
};

// Drops a trailing edition number ("Dimensions 1" → "Dimensions") and
// the noise words, for a second, looser search query (never a looser match).
export const queryVariants = (title: string): string[] => {
  const base = title.trim();
  const noNumber = base.replace(/\s+\d+$/, '').trim();
  const noNoise = significant(base).join(' ');
  const seen = new Set<string>();
  return [base, noNumber, noNoise].filter(value => {
    const key = norm(value);
    if (value.length < 2 || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};
