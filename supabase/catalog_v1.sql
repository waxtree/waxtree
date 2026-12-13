-- WaxTree catalog v1 — our own shared database of the music data the app
-- fetches from Discogs AND Bandcamp, so the second person to open an
-- artist/label (any account, any device) gets it instantly, and artists or
-- labels that only exist on Bandcamp are kept just like Discogs ones.
-- Run once in the Supabase SQL editor (project asmnqlqvlpcwcaaughuu).
-- Safe to re-run: every statement is "if not exists" / "drop ... if exists".
--
-- Replaces, once the app reads from it:
--   * discogs_node_cache — one pre-built JSON blob per Discogs artist/label
--     (lost if the first load is interrupted, capped at 200 tracks, not
--     queryable, no Bandcamp).
--   * discogs_search_cache — designed for raw Discogs responses, never created.
-- Nothing here touches user data (user_state, likes, trees): this is public
-- catalogue data only.
--
-- ── Identity ──
-- Every artist, label, master and release has OUR OWN id (uuid). Where it
-- came from is stored next to it:
--   discogs_id    Discogs' numeric id (unique per table)
--   bandcamp_url  the Bandcamp address, normalised by the app: https, lower-
--                 case host, no query/fragment/trailing slash. Band/label
--                 root for artists/labels (https://x.bandcamp.com or a custom
--                 domain), the album/track page for releases.
-- A row needs at least one of the two. One real artist on both sites is ONE
-- row with both columns filled (e.g. a Discogs artist whose profile links a
-- Bandcamp page the app has verified as theirs). A Bandcamp-only artist has
-- discogs_id null. Merging two rows that turn out to be the same artist is
-- a manual job for now (move the child rows, delete one) — the app never
-- guesses identity from names alone (same-name strangers are common on both
-- sites, see the Bandcamp domain-resolution history). If the app tries to
-- add a bandcamp_url (or discogs_id) that another row already holds, the
-- update fails with a unique violation: the app catches it, keeps the two
-- rows apart, and the merge waits for a manual check.
--
-- Writing from the app: upsert by the source key and read back our id, e.g.
--   from('catalog_artists').upsert({discogs_id, name}, {onConflict:'discogs_id'}).select('id,discogs_id')
-- then use those ids for the child rows. PostgREST's upsert only updates the
-- columns sent, so a "stub" (key + name only, fetched_at null) never wipes
-- the bio/image of a fully fetched row.
--
-- ── Model ──
--   catalog_artists / catalog_labels / catalog_masters   the entities
--   catalog_releases                                     one row per release (Discogs or Bandcamp)
--   catalog_tracks                                       its tracklist
--   catalog_release_artists                              who is credited on a release, and as what
--   catalog_track_artists                                per-track credits (various-artists, remixes)
--   catalog_release_labels                               label(s) + catalogue number
--   catalog_artist_links                                 aliases, group members
--   catalog_discographies (+ _items)                     an artist's/label's release list per source, to know what's missing
--   catalog_search_cache                                 search-bar results only (small, 7-day life)
--
-- Credits: Discogs gives structured credits (an artist id per credit) →
-- catalog_release_artists / catalog_track_artists. Bandcamp only gives a
-- printed name ("Artist A, Artist B") → artist_credit text on the release
-- or track, plus a structured link to the page owner (the Bandcamp artist
-- or label whose page we read it from). artist_credit is also filled for
-- Discogs, so the UI can always show one ready-made line.
--
-- fetched_at not null = the detail data (Discogs /artists/{id},
-- /releases/{id}…; Bandcamp bc-discography / bc-release-detail) is stored.
-- For a release it is written LAST, after its tracks and credits, so
-- "fetched_at not null" also means "complete". Bandcamp's per-track mp3
-- links expire after ~24h and are never stored here.
--
-- ── Writes and safety ──
-- Signed-in users write straight into these tables (no RPC). RLS lets
-- authenticated users insert/update but never delete; the CHECK constraints
-- cap lengths/ranges so a buggy or hostile client can't store junk or huge
-- payloads. Reads: signed-in users only, same as the current caches.
-- Trade-off of writing without an RPC: any signed-in user can overwrite a
-- row, and a multi-table write isn't one transaction (hence fetched_at last).
--
-- Rules the app's writer must follow, or Postgres rejects the whole batch:
--   * one CHECK failure fails every row in that upsert, so clamp/trim
--     free-text values first (Discogs year 0 → null, bpm parsed from notes
--     outside the range → null, over-long strings truncated, Bandcamp URLs
--     normalised);
--   * no duplicate keys inside one upsert array (e.g. an artist credited
--     "Remix" on two tracks of the same release = one
--     catalog_release_artists row) — dedupe before sending;
--   * the app can't delete, so a re-parse upserts over the old rows; if a
--     tracklist ever got shorter, the extra rows are cleaned up here by hand.
--
-- parse_version: bump in the app when the way a source response is turned
-- into these columns changes, so old rows can be re-parsed on their next
-- revalidation instead of all at once.

-- ───────────────────────── Entities ─────────────────────────

create table if not exists public.catalog_artists (
  id uuid primary key default gen_random_uuid(),
  discogs_id bigint unique check (discogs_id > 0),
  bandcamp_url text unique check (bandcamp_url ~ '^https://[a-z0-9.-]+$'),
  name text not null check (char_length(name) between 1 and 500),
  real_name text check (char_length(real_name) <= 500),
  profile text check (char_length(profile) <= 20000),          -- Discogs bio, markup stripped
  image_url text check (char_length(image_url) <= 1000),
  urls text[] check (cardinality(urls) <= 50),                   -- links from the Discogs profile
  location text check (char_length(location) <= 200),           -- Bandcamp "Berlin, Germany"
  tags text[] check (cardinality(tags) <= 30),                   -- Bandcamp genre tags
  wiki_bio text check (char_length(wiki_bio) <= 20000),        -- Wikipedia fallback when there's no bio
  wiki_image_url text check (char_length(wiki_image_url) <= 1000),
  parse_version smallint not null default 1,
  fetched_at timestamptz,                                       -- null = stub (key + name only)
  created_at timestamptz not null default now(),
  check (discogs_id is not null or bandcamp_url is not null)
);

create table if not exists public.catalog_labels (
  id uuid primary key default gen_random_uuid(),
  discogs_id bigint unique check (discogs_id > 0),
  bandcamp_url text unique check (bandcamp_url ~ '^https://[a-z0-9.-]+$'),
  name text not null check (char_length(name) between 1 and 500),
  profile text check (char_length(profile) <= 20000),
  image_url text check (char_length(image_url) <= 1000),
  urls text[] check (cardinality(urls) <= 50),
  country text check (char_length(country) <= 100),
  location text check (char_length(location) <= 200),
  tags text[] check (cardinality(tags) <= 30),
  parent_label_id uuid references public.catalog_labels (id),
  wiki_bio text check (char_length(wiki_bio) <= 20000),
  wiki_image_url text check (char_length(wiki_image_url) <= 1000),
  parse_version smallint not null default 1,
  fetched_at timestamptz,
  created_at timestamptz not null default now(),
  check (discogs_id is not null or bandcamp_url is not null)
);

-- A master groups every pressing/reissue of the same record (Discogs only).
create table if not exists public.catalog_masters (
  id uuid primary key default gen_random_uuid(),
  discogs_id bigint not null unique check (discogs_id > 0),
  title text not null check (char_length(title) between 1 and 1000),
  year smallint check (year between 1850 and 2100),
  main_release_discogs_id bigint check (main_release_discogs_id > 0), -- that release may not be stored yet
  fetched_at timestamptz,
  created_at timestamptz not null default now()
);

-- Aliases and group membership — the edges WaxTree digs along.
-- kind: 'alias' (same person, other name), 'member' (related_id is a member
-- of artist_id, a group), 'group' (artist_id is in group related_id).
create table if not exists public.catalog_artist_links (
  artist_id uuid not null references public.catalog_artists (id) on delete cascade,
  related_id uuid not null references public.catalog_artists (id) on delete cascade,
  kind text not null check (kind in ('alias', 'member', 'group')),
  primary key (artist_id, related_id, kind),
  check (artist_id <> related_id)
);

-- ───────────────────────── Releases ─────────────────────────

create table if not exists public.catalog_releases (
  id uuid primary key default gen_random_uuid(),
  discogs_id bigint unique check (discogs_id > 0),
  bandcamp_url text unique check (bandcamp_url ~ '^https://[a-z0-9.-]+/(album|track)/[^/?#[:space:]]+$'),
  master_id uuid references public.catalog_masters (id),
  title text not null check (char_length(title) between 1 and 1000),
  artist_credit text check (char_length(artist_credit) <= 1000), -- printed artist line, ready to display
  year smallint check (year between 1850 and 2100),
  released text check (char_length(released) <= 20),            -- the source's own date string, e.g. "1996-03-00"
  country text check (char_length(country) <= 100),
  -- Derived by the app from Discogs formats[].descriptions (EP, LP/Album,
  -- Single, Maxi-Single, Compilation, Mixed…) or Bandcamp's page type
  -- (album vs track); formats keeps Discogs' raw value so the rule can
  -- change later without refetching.
  release_type text not null default 'other'
    check (release_type in ('single', 'ep', 'album', 'compilation', 'mix', 'other')),
  formats jsonb check (jsonb_typeof(formats) = 'array' and pg_column_size(formats) <= 4000),
  is_vinyl boolean not null default false,
  is_digital boolean not null default false,
  genres text[] check (cardinality(genres) <= 20),
  styles text[] check (cardinality(styles) <= 30),               -- Discogs styles / Bandcamp tags
  cover_url text check (char_length(cover_url) <= 1000),
  thumb_url text check (char_length(thumb_url) <= 1000),
  -- Discogs' own video list ({uri,title,duration}); the app matches tracks
  -- to these before spending YouTube search quota.
  videos jsonb check (jsonb_typeof(videos) = 'array' and pg_column_size(videos) <= 50000),
  community_have integer check (community_have >= 0),         -- Discogs rarity signal for diggers
  community_want integer check (community_want >= 0),
  parse_version smallint not null default 1,
  fetched_at timestamptz,                                       -- written last: not null = tracks + credits stored
  created_at timestamptz not null default now(),
  check (discogs_id is not null or bandcamp_url is not null)
);

create table if not exists public.catalog_tracks (
  release_id uuid not null references public.catalog_releases (id) on delete cascade,
  idx smallint not null check (idx between 0 and 999),          -- order in the tracklist
  position text check (char_length(position) <= 20),            -- "A1", "B2", "3"…
  title text not null check (char_length(title) between 1 and 1000),
  artist_credit text check (char_length(artist_credit) <= 1000), -- when it differs from the release's
  duration_sec integer check (duration_sec between 0 and 86400),
  bpm smallint check (bpm between 1 and 999),                   -- parsed from track/release notes when present
  youtube_video_id text check (youtube_video_id ~ '^[A-Za-z0-9_-]{11}$'),
  primary key (release_id, idx)
);

-- Release-level credits. role: 'Main' for the release artist(s), otherwise
-- Discogs' extraartists role as-is ('Remix', 'Producer', 'Written-By'…).
-- A Bandcamp release gets one 'Main' row for the artist page it came from.
-- anv = the name variation printed on this release, if different.
create table if not exists public.catalog_release_artists (
  release_id uuid not null references public.catalog_releases (id) on delete cascade,
  artist_id uuid not null references public.catalog_artists (id),
  role text not null check (char_length(role) between 1 and 200),
  anv text check (char_length(anv) <= 500),
  sort smallint not null default 0,
  primary key (release_id, artist_id, role)
);

-- Track-level credits (various-artists compilations, "X Remix", featurings).
create table if not exists public.catalog_track_artists (
  release_id uuid not null,
  idx smallint not null,
  artist_id uuid not null references public.catalog_artists (id),
  role text not null check (char_length(role) between 1 and 200),
  anv text check (char_length(anv) <= 500),
  sort smallint not null default 0,
  primary key (release_id, idx, artist_id, role),
  foreign key (release_id, idx) references public.catalog_tracks (release_id, idx) on delete cascade
);

-- A Bandcamp release read from a label page gets one row for that label
-- (catno usually unknown → '').
create table if not exists public.catalog_release_labels (
  release_id uuid not null references public.catalog_releases (id) on delete cascade,
  label_id uuid not null references public.catalog_labels (id),
  catno text not null default '' check (char_length(catno) <= 100),
  sort smallint not null default 0,
  primary key (release_id, label_id, catno)
);

-- ───────────────────────── Discographies ─────────────────────────
-- An artist's/label's release list, one per source: Discogs'
-- /artists/{id}/releases or /labels/{id}/releases listing, or Bandcamp's
-- /music page (bc-discography). This is how the app knows what a node
-- SHOULD contain, and therefore which releases are still missing from
-- catalog_releases — so a second visit only fetches the gap, and an
-- interrupted first load is never wasted. An artist on both sites has two
-- rows here, one per source.

create table if not exists public.catalog_discographies (
  id bigint generated always as identity primary key,
  artist_id uuid references public.catalog_artists (id) on delete cascade,
  label_id uuid references public.catalog_labels (id) on delete cascade,
  source text not null check (source in ('discogs', 'bandcamp')),
  total_items integer check (total_items >= 0),                 -- what the source says it has
  listed_items integer check (listed_items >= 0),               -- how many we've stored in _items
  complete boolean not null default false,                      -- every page listed
  listed_at timestamptz not null default now(),                 -- last time the listing was (re)checked
  check (num_nonnulls(artist_id, label_id) = 1),
  unique (artist_id, source),
  unique (label_id, source)
);

-- item_ref is the item's key at its source: 'release:123' / 'master:456'
-- for Discogs, the album/track URL for Bandcamp. release_id is filled once
-- that release is in catalog_releases.
create table if not exists public.catalog_discography_items (
  discography_id bigint not null references public.catalog_discographies (id) on delete cascade,
  item_ref text not null check (char_length(item_ref) between 1 and 1000),
  release_id uuid references public.catalog_releases (id),
  main_release_ref text check (char_length(main_release_ref) <= 1000), -- Discogs master → the pressing to fetch
  role text check (char_length(role) <= 200),                   -- 'Main', 'Remix', 'Appearance'… (Discogs artists)
  title text check (char_length(title) <= 1000),
  artist_credit text check (char_length(artist_credit) <= 1000),
  year smallint check (year between 1850 and 2100),
  format text check (char_length(format) <= 300),
  thumb_url text check (char_length(thumb_url) <= 1000),
  sort integer not null default 0,                              -- position in the source's own order
  primary key (discography_id, item_ref)
);

-- ───────────────────────── Search bar ─────────────────────────
-- Only the search bar's results (the light list it renders, both sources
-- merged), not raw API responses. The app ignores rows older than 7 days
-- and overwrites them.

create table if not exists public.catalog_search_cache (
  query_key text primary key check (char_length(query_key) between 1 and 300),
  results jsonb not null check (jsonb_typeof(results) = 'array' and pg_column_size(results) <= 30000),
  cached_at timestamptz not null default now()
);

-- ───────────────────────── Indexes ─────────────────────────
-- Unique constraints already index discogs_id / bandcamp_url, and primary
-- keys cover lookups by release. These cover the reverse direction ("every
-- release this artist/label is on") and name lookups.

create index if not exists catalog_release_artists_artist_idx on public.catalog_release_artists (artist_id);
create index if not exists catalog_track_artists_artist_idx on public.catalog_track_artists (artist_id);
create index if not exists catalog_release_labels_label_idx on public.catalog_release_labels (label_id);
create index if not exists catalog_releases_master_idx on public.catalog_releases (master_id);
create index if not exists catalog_artist_links_related_idx on public.catalog_artist_links (related_id);
create index if not exists catalog_labels_parent_idx on public.catalog_labels (parent_label_id);
create index if not exists catalog_discography_items_release_idx on public.catalog_discography_items (release_id);
create index if not exists catalog_artists_name_idx on public.catalog_artists (lower(name));
create index if not exists catalog_labels_name_idx on public.catalog_labels (lower(name));

-- ───────────────────────── Row level security ─────────────────────────
-- Same audience as the current shared caches: signed-in users read and
-- write; nobody deletes from the app (cleanup is done here, by hand).

do $$
declare t text;
begin
  foreach t in array array[
    'catalog_artists', 'catalog_labels', 'catalog_masters', 'catalog_artist_links',
    'catalog_releases', 'catalog_tracks', 'catalog_release_artists', 'catalog_track_artists',
    'catalog_release_labels', 'catalog_discographies', 'catalog_discography_items',
    'catalog_search_cache'
  ] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "Signed-in users read the catalog" on public.%I', t);
    execute format('create policy "Signed-in users read the catalog" on public.%I for select to authenticated using (true)', t);
    execute format('drop policy if exists "Signed-in users add to the catalog" on public.%I', t);
    execute format('create policy "Signed-in users add to the catalog" on public.%I for insert to authenticated with check (true)', t);
    execute format('drop policy if exists "Signed-in users update the catalog" on public.%I', t);
    execute format('create policy "Signed-in users update the catalog" on public.%I for update to authenticated using (true) with check (true)', t);
    execute format('revoke delete on public.%I from anon, authenticated', t);
  end loop;
end $$;
