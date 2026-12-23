-- Security hardening.

-- 1. Only an admin can change where parents send money. Any leader can still make a new
--    calendar link. (The SQL Editor and the service key have no signed-in user, so they can.)
create or replace function public.guard_settings_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not public.is_admin()
     and (new.venmo_username is distinct from old.venmo_username
          or new.zelle_contact is distinct from old.zelle_contact) then
    raise exception 'Only an admin can change the troop payment accounts';
  end if;
  return new;
end $$;
drop trigger if exists guard_settings_update on public.settings;
create trigger guard_settings_update before update on public.settings
  for each row execute function public.guard_settings_update();

-- 2. The daily job also forgets parent names and contacts 60 days after a trip ends.
--    The sign-up itself (scout, payment) stays for the treasurer.
create or replace function public.daily_maintenance() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  archived int;
  cleared int;
begin
  update public.events set archived_at = now()
  where archived_at is null and auto_archive and ends_on < public.troop_today();
  get diagnostics archived = row_count;

  update public.registrations r set parent_name = null, parent_contact = null
  from public.events e
  where e.id = r.event_id and e.ends_on < public.troop_today() - 60
    and (r.parent_name is not null or r.parent_contact is not null);
  get diagnostics cleared = row_count;

  insert into public.backup_log (kind, ok, message)
  values ('keepalive', true, archived || ' event(s) archived, ' || cleared || ' parent contact(s) cleared');
  return jsonb_build_object('archived', archived, 'contacts_cleared', cleared);
end $$;
revoke all on function public.daily_maintenance() from public, anon, authenticated;
grant execute on function public.daily_maintenance() to service_role;

-- 3. Visitors who aren't signed in (the anon role) reach data only through the public_*
--    functions. Row level security already hides every row from them; this removes the
--    table access too, in case a policy is ever written too broadly.
revoke all on all tables in schema public from anon;
revoke all on all sequences in schema public from anon;
revoke all on all functions in schema public from anon;
alter default privileges for role postgres in schema public revoke all on tables from anon;
alter default privileges for role postgres in schema public revoke all on sequences from anon;
alter default privileges for role postgres in schema public revoke all on functions from anon;

grant execute on function public.public_event(text) to anon;
grant execute on function public.public_scouts(text) to anon;
grant execute on function public.public_signup(text, uuid[], text, text, text) to anon;
grant execute on function public.public_report_payment(text, uuid[], uuid[], text, text) to anon;
grant execute on function public.public_calendar_token(text) to anon;
grant execute on function public.public_calendar(text) to anon;
