-- "Delete account" without the service-role key: a signed-in user can delete
-- exactly their own auth.users row (never anyone else's — the id comes from
-- their own session, not from the request). Everything else cascades from
-- that row, same as before (user_state, digging_events, profiles, trees,
-- nodes, contact_messages, …). Run once in the Supabase SQL editor.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
