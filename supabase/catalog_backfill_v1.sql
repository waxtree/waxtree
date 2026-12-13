-- WaxTree catalog — one-time backfill from discogs_node_cache.
-- Copies every artist/label node anyone has ever explored (the pre-built
-- JSON blobs in discogs_node_cache) into the catalog tables from
-- catalog_v1.sql, so nothing already explored has to be fetched from
-- Discogs again once the app reads from the catalog.
--
-- Run AFTER catalog_v1.sql, in the Supabase SQL editor. Safe to re-run.
-- Additive only:
--   * never deletes or changes discogs_node_cache (it stays as it is);
--   * never touches user data (user_state, likes, trees, searches);
--   * never overwrites a catalog row the app itself wrote — every insert is
--     ON CONFLICT DO NOTHING, and the only updates fill empty fields.
--
-- What the blobs don't have, and so the backfilled rows don't either:
-- vinyl side positions are kept only when the track id carried them
-- ("123-A1"), extra credits (Remix, Producer…) and Discogs' release
-- listings are missing. Backfilled rows are marked parse_version = 0, so the
-- app can tell them apart and refresh them from Discogs over time.
-- fetched_at is set to the blob's cached_at: the tracklist IS stored.

begin;

-- Every track of every blob, with its release id parsed from the track id
-- ("{releaseId}-{position or index}"; master-only releases "m{id}-…" have
-- no release id and are skipped).
create temp table bf_raw on commit drop as
select
  c.type as node_type,
  nullif(regexp_replace(c.discogs_id, '\D', '', 'g'), '')::bigint as node_did,
  c.data->>'name' as node_name,
  c.cached_at,
  t.ord,
  t.v as t,
  substring(t.v->>'id' from '^(\d+)-')::bigint as release_did,
  substring(t.v->>'id' from '^\d+-(.*)$') as pos
from public.discogs_node_cache c
cross join lateral jsonb_array_elements(case when jsonb_typeof(c.data->'tracks') = 'array' then c.data->'tracks' else '[]'::jsonb end)
  with ordinality as t(v, ord)
where c.discogs_id ~ '^\d+$';

delete from bf_raw where release_did is null or release_did <= 0;

-- Each release is taken from ONE blob (the most recent one that has it), so
-- its tracklist order is consistent.
create temp table bf_pick on commit drop as
select distinct on (release_did) release_did, node_type, node_did, cached_at
from bf_raw
order by release_did, cached_at desc, node_type, node_did;

create temp table bf_tracks on commit drop as
select distinct on (r.release_did, r.t->>'id')
  r.*
from bf_raw r
join bf_pick p using (release_did, node_type, node_did)
order by r.release_did, r.t->>'id', r.ord;

-- ───────── Entities ─────────

insert into public.catalog_artists (discogs_id, name, profile, image_url, parse_version, fetched_at)
select distinct on (c.discogs_id::bigint)
  c.discogs_id::bigint,
  left(coalesce(nullif(trim(c.data->>'name'), ''), 'Unknown'), 500),
  left(nullif(c.data->>'bio', ''), 20000),
  left(nullif(c.data->>'imageUrl', ''), 1000),
  0,
  c.cached_at
from public.discogs_node_cache c
where c.type = 'artist' and c.discogs_id ~ '^\d+$' and c.discogs_id::bigint > 0
order by c.discogs_id::bigint, c.cached_at desc
on conflict (discogs_id) do nothing;

insert into public.catalog_labels (discogs_id, name, profile, image_url, country, parse_version, fetched_at)
select distinct on (c.discogs_id::bigint)
  c.discogs_id::bigint,
  left(coalesce(nullif(trim(c.data->>'name'), ''), 'Unknown'), 500),
  left(nullif(c.data->>'bio', ''), 20000),
  left(nullif(c.data->>'imageUrl', ''), 1000),
  left(nullif(c.data->>'country', ''), 100),
  0,
  c.cached_at
from public.discogs_node_cache c
where c.type = 'label' and c.discogs_id ~ '^\d+$' and c.discogs_id::bigint > 0
order by c.discogs_id::bigint, c.cached_at desc
on conflict (discogs_id) do nothing;

-- Artists/labels only mentioned (aliases, credits, labels of releases) → stubs.
insert into public.catalog_artists (discogs_id, name)
select distinct on (did) did, name from (
  select (a->>'id')::bigint as did, left(trim(a->>'name'), 500) as name
  from public.discogs_node_cache c
  cross join lateral jsonb_array_elements(case when jsonb_typeof(c.data->'aliases') = 'array' then c.data->'aliases' else '[]'::jsonb end) a
  where c.type = 'artist' and (a->>'id') ~ '^\d+$'
  union all
  select (t->>'releaseArtistId')::bigint, left(trim(t->>'releaseArtistName'), 500)
  from bf_tracks where (t->>'releaseArtistId') ~ '^\d+$'
  union all
  select (ta->>'id')::bigint, left(trim(ta->>'name'), 500)
  from bf_tracks cross join lateral jsonb_array_elements(case when jsonb_typeof(t->'trackArtists') = 'array' then t->'trackArtists' else '[]'::jsonb end) ta
  where (ta->>'id') ~ '^\d+$'
  union all
  select (t->>'trackArtistId')::bigint, left(trim(split_part(t->>'trackArtistName', ', ', 1)), 500)
  from bf_tracks where (t->>'trackArtistId') ~ '^\d+$' and jsonb_typeof(t->'trackArtists') is distinct from 'array'
) s
where did > 0 and coalesce(name, '') <> ''
order by did
on conflict (discogs_id) do nothing;

-- Label of each release: artist nodes store it in labelId/label; label
-- nodes store the real label in trueLabelId (label/labelId there are the
-- track's artist, for display), falling back to the node's own label.
create temp table bf_release_labels on commit drop as
select release_did, label_did, max(label_name) as label_name, coalesce(max(nullif(catno, '')), '') as catno
from (
  select release_did,
    case when node_type = 'label'
      then coalesce(nullif(t->>'trueLabelId', '')::bigint, node_did)
      else nullif(t->>'labelId', '')::bigint end as label_did,
    case when node_type = 'label' then node_name else t->>'label' end as label_name,
    left(coalesce(t->>'catno', ''), 100) as catno
  from bf_raw
  where (node_type = 'label' and coalesce(t->>'trueLabelId', '') ~ '^\d*$')
     or (node_type = 'artist' and coalesce(t->>'labelId', '') ~ '^\d+$')
) s
where label_did > 0
group by release_did, label_did;

insert into public.catalog_labels (discogs_id, name)
select label_did, left(trim(max(label_name)), 500)
from bf_release_labels
where coalesce(trim(label_name), '') <> ''
group by label_did
on conflict (discogs_id) do nothing;

-- Parent and sub-labels of explored labels.
insert into public.catalog_labels (discogs_id, name)
select distinct on (did) did, name from (
  select (c.data->'parentLabel'->>'id')::bigint as did, left(trim(c.data->'parentLabel'->>'name'), 500) as name
  from public.discogs_node_cache c
  where c.type = 'label' and (c.data->'parentLabel'->>'id') ~ '^\d+$'
  union all
  select (s->>'id')::bigint, left(trim(s->>'name'), 500)
  from public.discogs_node_cache c
  cross join lateral jsonb_array_elements(case when jsonb_typeof(c.data->'sublabels') = 'array' then c.data->'sublabels' else '[]'::jsonb end) s
  where c.type = 'label' and (s->>'id') ~ '^\d+$'
) s
where did > 0 and coalesce(name, '') <> ''
order by did
on conflict (discogs_id) do nothing;

update public.catalog_labels l
set parent_label_id = p.id
from public.discogs_node_cache c
join public.catalog_labels p on p.discogs_id = (c.data->'parentLabel'->>'id')::bigint
where c.type = 'label' and (c.data->'parentLabel'->>'id') ~ '^\d+$' and c.discogs_id ~ '^\d+$'
  and l.discogs_id = c.discogs_id::bigint and l.parent_label_id is null and p.id <> l.id;

update public.catalog_labels l
set parent_label_id = p.id
from public.discogs_node_cache c
cross join lateral jsonb_array_elements(case when jsonb_typeof(c.data->'sublabels') = 'array' then c.data->'sublabels' else '[]'::jsonb end) s
join public.catalog_labels p on p.discogs_id = c.discogs_id::bigint
where c.type = 'label' and c.discogs_id ~ '^\d+$' and (s->>'id') ~ '^\d+$'
  and l.discogs_id = (s->>'id')::bigint and l.parent_label_id is null and p.id <> l.id;

-- Aliases.
insert into public.catalog_artist_links (artist_id, related_id, kind)
select distinct a.id, r.id, 'alias'
from public.discogs_node_cache c
cross join lateral jsonb_array_elements(case when jsonb_typeof(c.data->'aliases') = 'array' then c.data->'aliases' else '[]'::jsonb end) al
join public.catalog_artists a on a.discogs_id = c.discogs_id::bigint
join public.catalog_artists r on r.discogs_id = (al->>'id')::bigint
where c.type = 'artist' and c.discogs_id ~ '^\d+$' and (al->>'id') ~ '^\d+$' and a.id <> r.id
on conflict do nothing;

-- Bandcamp page from the Discogs profile (already normalised by the engine);
-- skipped when another row already owns that page.
update public.catalog_artists a
set bandcamp_url = x.url
from (
  select distinct on (url) discogs_id::bigint as did, lower(c.data->>'bandcampUrl') as url
  from public.discogs_node_cache c
  where c.type = 'artist' and c.discogs_id ~ '^\d+$' and lower(c.data->>'bandcampUrl') ~ '^https://[a-z0-9.-]+$'
  order by url, cached_at desc
) x
where a.discogs_id = x.did and a.bandcamp_url is null
  and not exists (select 1 from public.catalog_artists b where b.bandcamp_url = x.url);

update public.catalog_labels l
set bandcamp_url = x.url
from (
  select distinct on (url) discogs_id::bigint as did, lower(c.data->>'bandcampUrl') as url
  from public.discogs_node_cache c
  where c.type = 'label' and c.discogs_id ~ '^\d+$' and lower(c.data->>'bandcampUrl') ~ '^https://[a-z0-9.-]+$'
  order by url, cached_at desc
) x
where l.discogs_id = x.did and l.bandcamp_url is null
  and not exists (select 1 from public.catalog_labels b where b.bandcamp_url = x.url);

-- Masters, from altIds ("m{masterId}").
insert into public.catalog_masters (discogs_id, title, year)
select distinct on (mid) mid, left(coalesce(nullif(trim(t->>'album'), ''), 'Untitled'), 1000),
  case when (t->>'year') ~ '^\d{4}$' and (t->>'year')::int between 1850 and 2100 then (t->>'year')::smallint end
from (
  select substring(m from '^m(\d+)$')::bigint as mid, t
  from bf_tracks cross join lateral jsonb_array_elements_text(case when jsonb_typeof(t->'altIds') = 'array' then t->'altIds' else '[]'::jsonb end) m
) s
where mid > 0
order by mid
on conflict (discogs_id) do nothing;

-- ───────── Releases and tracks ─────────

insert into public.catalog_releases
  (discogs_id, master_id, title, artist_credit, year, styles, thumb_url, is_vinyl, is_digital, parse_version, fetched_at)
select distinct on (bt.release_did)
  bt.release_did,
  m.id,
  left(coalesce(nullif(trim(bt.t->>'album'), ''), 'Untitled'), 1000),
  left(nullif(trim(bt.t->>'releaseArtistName'), ''), 1000),
  case when (bt.t->>'year') ~ '^\d{4}$' and (bt.t->>'year')::int between 1850 and 2100 then (bt.t->>'year')::smallint end,
  (select array_agg(left(trim(s), 200)) from (select s from unnest(string_to_array(coalesce(bt.t->>'genre', ''), ' · ')) s where trim(s) <> '' limit 30) x),
  left(nullif(bt.t->>'thumbUrl', ''), 1000),
  coalesce((bt.t->>'hasVinyl')::boolean, false),
  coalesce((bt.t->>'digital')::boolean, false),
  0,
  bt.cached_at
from bf_tracks bt
left join public.catalog_masters m
  on m.discogs_id = (select substring(x from '^m(\d+)$')::bigint
                     from jsonb_array_elements_text(case when jsonb_typeof(bt.t->'altIds') = 'array' then bt.t->'altIds' else '[]'::jsonb end) x
                     where x ~ '^m\d+$' limit 1)
order by bt.release_did, bt.ord
on conflict (discogs_id) do nothing;

-- Only releases this backfill created (parse_version 0) get tracks/credits
-- from it — a release the app already wrote keeps its own, fuller data.
create temp table bf_rel on commit drop as
select r.id, r.discogs_id from public.catalog_releases r
where r.parse_version = 0 and r.discogs_id in (select release_did from bf_pick);

insert into public.catalog_tracks (release_id, idx, position, title, artist_credit, duration_sec, bpm, youtube_video_id)
select
  r.id,
  (row_number() over (partition by bt.release_did order by bt.ord) - 1)::smallint,
  left(nullif(bt.pos, ''), 20),
  left(trim(bt.t->>'title'), 1000),
  left(nullif(trim(bt.t->>'trackArtistName'), ''), 1000),
  -- unknown/empty duration → null (coalesce first: least() skips nulls)
  nullif(least(coalesce(case
    when (bt.t->>'duration') ~ '^\d{1,3}:\d{1,2}$'
      then split_part(bt.t->>'duration', ':', 1)::int * 60 + split_part(bt.t->>'duration', ':', 2)::int
    when (bt.t->>'duration') ~ '^\d{1,2}:\d{1,2}:\d{1,2}$'
      then split_part(bt.t->>'duration', ':', 1)::int * 3600 + split_part(bt.t->>'duration', ':', 2)::int * 60 + split_part(bt.t->>'duration', ':', 3)::int
  end, 0), 86400), 0),
  case when (bt.t->>'bpm') ~ '^\d{1,3}$' and (bt.t->>'bpm')::int between 1 and 999 then (bt.t->>'bpm')::smallint end,
  case when (bt.t->>'videoId') ~ '^[A-Za-z0-9_-]{11}$' then bt.t->>'videoId' end
from bf_tracks bt
join bf_rel r on r.discogs_id = bt.release_did
where coalesce(trim(bt.t->>'title'), '') <> ''
on conflict (release_id, idx) do nothing;

insert into public.catalog_release_artists (release_id, artist_id, role, sort)
select distinct on (r.id) r.id, a.id, 'Main', 0
from bf_tracks bt
join bf_rel r on r.discogs_id = bt.release_did
join public.catalog_artists a on a.discogs_id = (bt.t->>'releaseArtistId')::bigint
where (bt.t->>'releaseArtistId') ~ '^\d+$'
order by r.id, bt.ord
on conflict do nothing;

-- Every release inside an explored ARTIST node is one of that artist's own
-- (Main) releases — the node loader only lists role=Main releases — even
-- when the release credits someone else first. Without this, co-credited
-- releases are linked only to their first artist.
insert into public.catalog_release_artists (release_id, artist_id, role, sort)
select distinct r.id, a.id, 'Main', 1
from public.discogs_node_cache c
cross join lateral jsonb_array_elements(case when jsonb_typeof(c.data->'tracks') = 'array' then c.data->'tracks' else '[]'::jsonb end) t
join public.catalog_releases r on r.discogs_id = substring(t->>'id' from '^(\d+)-')::bigint and r.parse_version = 0
join public.catalog_artists a on a.discogs_id = c.discogs_id::bigint
where c.type = 'artist' and c.discogs_id ~ '^\d+$' and (t->>'id') ~ '^\d+-'
on conflict do nothing;

insert into public.catalog_track_artists (release_id, idx, artist_id, role, sort)
select distinct on (t.release_id, t.idx, a.id) t.release_id, t.idx, a.id, 'Main', (s.n - 1)::smallint
from (
  select r.id as release_id,
    (row_number() over (partition by bt.release_did order by bt.ord) - 1)::smallint as idx,
    bt.t
  from bf_tracks bt join bf_rel r on r.discogs_id = bt.release_did
  where coalesce(trim(bt.t->>'title'), '') <> ''
) t
cross join lateral (
  select (x->>'id') as did, n from jsonb_array_elements(case when jsonb_typeof(t.t->'trackArtists') = 'array' then t.t->'trackArtists' else '[]'::jsonb end) with ordinality y(x, n)
  union all
  select t.t->>'trackArtistId', 1 where jsonb_typeof(t.t->'trackArtists') is distinct from 'array' and (t.t->>'trackArtistId') ~ '^\d+$'
) s
join public.catalog_artists a on a.discogs_id = s.did::bigint
join public.catalog_tracks ct on ct.release_id = t.release_id and ct.idx = t.idx
where s.did ~ '^\d+$'
order by t.release_id, t.idx, a.id, s.n
on conflict do nothing;

insert into public.catalog_release_labels (release_id, label_id, catno, sort)
select r.id, l.id, bl.catno, 0
from bf_release_labels bl
join bf_rel r on r.discogs_id = bl.release_did
join public.catalog_labels l on l.discogs_id = bl.label_did
on conflict do nothing;

-- Every release inside an explored LABEL node belongs to that label's own
-- listing (Discogs includes sub-label releases and co-releases there), even
-- when the release names another label first. Catalogue number only when
-- the track's label is this label; skipped if the pair is already linked.
insert into public.catalog_release_labels (release_id, label_id, catno, sort)
select distinct on (r.id, l.id) r.id, l.id,
  case when coalesce(t->>'trueLabelId', '') = c.discogs_id then left(coalesce(t->>'catno', ''), 100) else '' end,
  1
from public.discogs_node_cache c
cross join lateral jsonb_array_elements(case when jsonb_typeof(c.data->'tracks') = 'array' then c.data->'tracks' else '[]'::jsonb end) t
join public.catalog_releases r on r.discogs_id = substring(t->>'id' from '^(\d+)-')::bigint and r.parse_version = 0
join public.catalog_labels l on l.discogs_id = c.discogs_id::bigint
where c.type = 'label' and c.discogs_id ~ '^\d+$' and (t->>'id') ~ '^\d+-'
  and not exists (select 1 from public.catalog_release_labels x where x.release_id = r.id and x.label_id = l.id)
order by r.id, l.id
on conflict do nothing;

commit;
