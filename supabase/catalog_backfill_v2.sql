-- WaxTree catalog — backfill v2 (run once, after catalog_backfill_v1.sql)
--
-- Fills two things v1 left out, so nodes rebuilt from the catalog match the
-- nodes users already opened:
--
-- 1. Release artists for LABEL nodes saved by older app versions. Those
--    blobs have no releaseArtistId on their tracks; the release's artist is
--    only in the track's exploreId/label (a label node shows the artist in
--    the "label" slot). Only used when the track has no per-track artist
--    (then exploreId is the release's own first artist) and the release has
--    no first artist yet.
-- 2. One Discogs discography row per explored artist/label, holding the
--    release count the node showed (its trackCount), so "N releases" stays
--    right. listed_items 0 / complete false: no listing items are stored,
--    the reader falls back to the releases linked in the catalog. The app's
--    writer later overwrites the row with a real listing.
-- 3. Each master's main release, where unknown. A release inside an
--    explored ARTIST node that belongs to a master is that master's main
--    release (Discogs' artist listing reads every master through it). The
--    reader needs it to pick the right pressing when several are stored.
--
-- Additive only: ON CONFLICT DO NOTHING; updates only fill empty fields
-- (artist credit of backfilled releases, unknown master main release).
-- Never touches user data or discogs_node_cache. Safe to re-run.

begin;

create temp table bf2_label_tracks on commit drop as
select
  c.cached_at,
  substring(t->>'id' from '^(\d+)-')::bigint as release_did,
  (t->>'exploreId')::bigint as artist_did,
  left(trim(t->>'label'), 500) as artist_name
from public.discogs_node_cache c
cross join lateral jsonb_array_elements(case when jsonb_typeof(c.data->'tracks') = 'array' then c.data->'tracks' else '[]'::jsonb end) t
where c.type = 'label'
  and c.discogs_id ~ '^\d+$'
  and (t->>'id') ~ '^\d+-'
  and (t->>'exploreId') ~ '^\d{1,18}$'
  and (t->>'exploreId')::bigint > 0
  and coalesce(trim(t->>'trackArtistName'), '') = ''
  and coalesce(trim(t->>'label'), '') <> '';

insert into public.catalog_artists (discogs_id, name)
select distinct on (artist_did) artist_did, artist_name
from bf2_label_tracks
order by artist_did, cached_at desc
on conflict (discogs_id) do nothing;

insert into public.catalog_release_artists (release_id, artist_id, role, sort)
select distinct on (r.id) r.id, a.id, 'Main', 0
from bf2_label_tracks bt
join public.catalog_releases r on r.discogs_id = bt.release_did and r.parse_version = 0
join public.catalog_artists a on a.discogs_id = bt.artist_did
where not exists (
  select 1 from public.catalog_release_artists x
  where x.release_id = r.id and x.role = 'Main' and x.sort = 0
)
order by r.id, bt.cached_at desc
on conflict do nothing;

update public.catalog_releases r
set artist_credit = src.artist_name
from (
  select distinct on (release_did) release_did, artist_name
  from bf2_label_tracks
  order by release_did, cached_at desc
) src
where r.discogs_id = src.release_did
  and r.parse_version = 0
  and r.artist_credit is null;

insert into public.catalog_discographies (artist_id, source, total_items, listed_items, complete, listed_at)
select distinct on (a.id) a.id, 'discogs', (c.data->>'trackCount')::int, 0, false, c.cached_at
from public.discogs_node_cache c
join public.catalog_artists a on a.discogs_id = c.discogs_id::bigint
where c.type = 'artist' and c.discogs_id ~ '^\d+$' and (c.data->>'trackCount') ~ '^\d{1,9}$'
order by a.id, c.cached_at desc
on conflict (artist_id, source) do nothing;

insert into public.catalog_discographies (label_id, source, total_items, listed_items, complete, listed_at)
select distinct on (l.id) l.id, 'discogs', (c.data->>'trackCount')::int, 0, false, c.cached_at
from public.discogs_node_cache c
join public.catalog_labels l on l.discogs_id = c.discogs_id::bigint
where c.type = 'label' and c.discogs_id ~ '^\d+$' and (c.data->>'trackCount') ~ '^\d{1,9}$'
order by l.id, c.cached_at desc
on conflict (label_id, source) do nothing;

update public.catalog_masters m
set main_release_discogs_id = src.release_did
from (
  select distinct on (master_did) master_did, release_did
  from (
    select
      substring(x from '^m(\d+)$')::bigint as master_did,
      substring(t->>'id' from '^(\d+)-')::bigint as release_did,
      c.cached_at
    from public.discogs_node_cache c
    cross join lateral jsonb_array_elements(case when jsonb_typeof(c.data->'tracks') = 'array' then c.data->'tracks' else '[]'::jsonb end) t
    cross join lateral jsonb_array_elements_text(case when jsonb_typeof(t->'altIds') = 'array' then t->'altIds' else '[]'::jsonb end) x
    where c.type = 'artist' and (t->>'id') ~ '^\d+-' and x ~ '^m\d{1,18}$'
  ) y
  where release_did > 0
  order by master_did, cached_at desc
) src
where m.discogs_id = src.master_did
  and m.main_release_discogs_id is null;

commit;
