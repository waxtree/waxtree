-- "Request access" from the app's Feature-coming-soon popup, read in /admin.
-- Run once in the Supabase SQL editor (project asmnqlqvlpcwcaaughuu), after
-- contact_messages.sql. Safe to run more than once. Changes no existing rows.
--
-- Access requests reuse contact_messages, so they show up in the same admin
-- inbox:
--   kind    = 'access'
--   page    = 'limit:branches' or 'limit:nodes' (the free limit that was hit)
--   user_id = the signed-in user (RLS already enforces auth.uid() = user_id)
--   created_at = when it was sent
-- The partial unique index below allows one request per user per limit, so a
-- user can't flood the inbox: the app treats the duplicate-key error as
-- "you've already requested access".

-- 1. Allow the new kind. The check constraint was created inline, so drop it
--    by looking it up instead of guessing its name.
do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.contact_messages'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%kind%'
  loop
    execute format('alter table public.contact_messages drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.contact_messages
  add constraint contact_messages_kind_check
  check (kind in ('bug', 'idea', 'question', 'other', 'access'));

-- 2. One access request per user per limit.
create unique index if not exists contact_messages_one_access_request_idx
  on public.contact_messages (user_id, page)
  where kind = 'access';
