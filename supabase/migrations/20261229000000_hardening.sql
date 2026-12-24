-- Security hardening.

-- 1. Functions: only the roles that need them can call them.
--    Postgres lets everyone (the PUBLIC role) run a new function unless told otherwise, so the
--    earlier "revoke ... from anon" didn't stop visitors calling helpers through /rest/v1/rpc.
--    Triggers still fire without this permission, so trigger functions get no grants at all.
revoke execute on all functions in schema public from public, anon, authenticated;
alter default privileges for role postgres in schema public revoke execute on functions from public;
alter default privileges for role postgres in schema public revoke execute on functions from anon, authenticated;

-- The public pages (parent link, calendar feed, camp page, main page list).
grant execute on function public.public_event(text) to anon, authenticated;
grant execute on function public.public_scouts(text) to anon, authenticated;
grant execute on function public.public_signup(text, uuid[], text, text, text) to anon, authenticated;
grant execute on function public.public_report_payment(text, uuid[], uuid[], text, text) to anon, authenticated;
grant execute on function public.public_calendar_token(text) to anon, authenticated;
grant execute on function public.public_calendar(text) to anon, authenticated;
grant execute on function public.public_upcoming() to anon, authenticated;
grant execute on function public.public_camp_family(text) to anon, authenticated;
grant execute on function public.public_camp_pick(text, uuid) to anon, authenticated;
grant execute on function public.public_camp_unpick(text, uuid) to anon, authenticated;

-- Signed-in leaders: used by row rules, column defaults and leader actions.
grant execute on function public.is_leader() to authenticated;
grant execute on function public.is_admin() to authenticated;
grant execute on function public.random_code(int) to authenticated;
grant execute on function public.camp_token() to authenticated;
grant execute on function public.troop_today() to authenticated;
grant execute on function public.event_is_archived(public.events) to authenticated;
grant execute on function public.camp_overlaps(uuid, uuid) to authenticated;
grant execute on function public.camp_pick(uuid, uuid) to authenticated;
grant execute on function public.save_camp_schedule(uuid, jsonb, text) to authenticated;

-- Fixed search paths, so a function never picks up a look-alike object from another schema.
alter function public.troop_today() set search_path = public;
alter function public.event_is_archived(public.events) set search_path = public;
alter function public.random_code(int) set search_path = public, extensions;

-- 2. Wrong-password limit. Every sign-in reaches Supabase from the site's server, so Supabase's
--    own per-address limit can't tell one guesser from all leaders. This counts by email.
create table if not exists public.login_failures (
  email text not null,
  at timestamptz not null default now()
);
create index if not exists login_failures_email_at on public.login_failures (email, at);
alter table public.login_failures enable row level security;
revoke all on public.login_failures from anon, authenticated;

create or replace function public.login_blocked(p_email text) returns boolean
language sql stable security definer set search_path = public as $$
  select count(*) >= 5 from public.login_failures
  where email = lower(trim(p_email)) and at > now() - interval '15 minutes'
$$;

create or replace function public.note_login(p_email text, p_ok boolean) returns void
language plpgsql volatile security definer set search_path = public as $$
begin
  if p_ok then
    delete from public.login_failures where email = lower(trim(p_email));
  else
    insert into public.login_failures (email) values (lower(trim(left(p_email, 320))));
  end if;
end $$;
revoke all on function public.login_blocked(text) from public, anon, authenticated;
revoke all on function public.note_login(text, boolean) from public, anon, authenticated;
grant execute on function public.login_blocked(text) to service_role;
grant execute on function public.note_login(text, boolean) to service_role;

-- 3. Limits on the public parent link, so nobody can flood a trip's list.
--    Leaders adding scouts themselves (source 'leader') aren't limited.
create or replace function public.limit_link_signups() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.source <> 'link' then
    return new;
  end if;
  if new.scout_id is null and (
    select count(*) from public.registrations
    where event_id = new.event_id and source = 'link' and scout_id is null and created_at > now() - interval '1 hour'
  ) >= 20 then
    raise exception 'Too many sign-ups right now. Please try again in a little while.' using errcode = 'P0001';
  end if;
  if (
    select count(*) from public.registrations
    where event_id = new.event_id and source = 'link' and created_at > now() - interval '1 hour'
  ) >= 60 then
    raise exception 'Too many sign-ups right now. Please try again in a little while.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists limit_link_signups on public.registrations;
create trigger limit_link_signups before insert on public.registrations
  for each row execute function public.limit_link_signups();

-- A payment holds only its latest report, so the limit is per trip: at most 60 parent
-- reports an hour.
create or replace function public.limit_payment_reports() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.entered_by <> 'parent' then
    return new;
  end if;
  if (
    select count(*) from public.payments p
    join public.registrations r on r.id = p.registration_id
    where r.event_id = (select event_id from public.registrations where id = new.registration_id)
      and p.entered_by = 'parent' and p.reported_at > now() - interval '1 hour'
  ) >= 60 then
    raise exception 'Too many payment reports right now. Please try again in a little while.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists limit_payment_reports on public.payments;
create trigger limit_payment_reports before insert or update on public.payments
  for each row execute function public.limit_payment_reports();
revoke all on function public.limit_link_signups() from public, anon, authenticated;
revoke all on function public.limit_payment_reports() from public, anon, authenticated;

-- 4. The daily job also forgets old wrong-password records.
create or replace function public.daily_maintenance() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  archived int;
  cleared int;
  boards int;
  links int;
begin
  update public.events set archived_at = now()
  where archived_at is null and auto_archive and ends_on < public.troop_today();
  get diagnostics archived = row_count;

  update public.registrations r set parent_name = null, parent_contact = null
  from public.events e
  where e.id = r.event_id and e.ends_on < public.troop_today() - 60
    and (r.parent_name is not null or r.parent_contact is not null);
  get diagnostics cleared = row_count;

  delete from public.advancements where stage = 'done' and board_on < public.troop_today() - 60;
  get diagnostics boards = row_count;

  update public.camp_scouts cs set portal_url = null, family_token = null
  from public.registrations r join public.events e on e.id = r.event_id
  where r.id = cs.registration_id and e.ends_on < public.troop_today() - 60
    and (cs.portal_url is not null or cs.family_token is not null);
  get diagnostics links = row_count;

  delete from public.login_failures where at < now() - interval '1 day';

  insert into public.backup_log (kind, ok, message)
  values ('keepalive', true, archived || ' event(s) archived, ' || cleared || ' parent contact(s) cleared, '
    || boards || ' old board record(s) removed, ' || links || ' camp link(s) cleared');
  return jsonb_build_object('archived', archived, 'contacts_cleared', cleared, 'boards_removed', boards, 'portal_links_cleared', links);
end $$;
revoke all on function public.daily_maintenance() from public, anon, authenticated;
grant execute on function public.daily_maintenance() to service_role;
