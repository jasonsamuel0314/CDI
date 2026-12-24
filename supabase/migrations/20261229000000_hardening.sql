-- Security hardening.

-- 1. Functions: only the roles that need them can call them.
--    Postgres lets everyone (the PUBLIC role) run a new function unless told otherwise, so the
--    earlier "revoke ... from anon" didn't stop visitors calling helpers through /rest/v1/rpc.
--    Triggers still fire without this permission, so trigger functions get no grants at all.
revoke execute on all functions in schema public from public, anon, authenticated;
-- New functions: the PUBLIC default is global, so it is removed globally; anon and authenticated
-- get their default per schema from Supabase.
alter default privileges for role postgres revoke execute on functions from public;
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
--    own per-address limit can't tell one guesser from all leaders. The site passes the
--    visitor's address (hashed); five wrong passwords for one email from one address block
--    that pair for 15 minutes, and one address can't make more than 30 tries in 15 minutes.
--    Someone elsewhere guessing can't lock a leader out of their own device.
create table if not exists public.login_failures (
  email text not null,
  ip_hash text not null,
  at timestamptz not null default now()
);
create index if not exists login_failures_email_ip_at on public.login_failures (email, ip_hash, at);
create index if not exists login_failures_ip_at on public.login_failures (ip_hash, at);
alter table public.login_failures enable row level security;
revoke all on public.login_failures from anon, authenticated;

-- Call before checking a password. Counts the try at once (so tries sent all together are
-- counted too) and says whether it may go ahead.
create or replace function public.login_begin(p_email text, p_ip text) returns boolean
language plpgsql volatile security definer set search_path = public, extensions as $$
declare
  em text := lower(trim(left(p_email, 320)));
  ih text := encode(digest(coalesce(p_ip, ''), 'sha256'), 'hex');
begin
  perform pg_advisory_xact_lock(hashtext(ih));
  if (select count(*) from public.login_failures where ip_hash = ih and at > now() - interval '15 minutes') >= 30
     or (select count(*) from public.login_failures where email = em and ip_hash = ih and at > now() - interval '15 minutes') >= 5 then
    return false;
  end if;
  insert into public.login_failures (email, ip_hash) values (em, ih);
  return true;
end $$;

-- Call after a right password: forgets that email's wrong tries.
create or replace function public.login_ok(p_email text) returns void
language sql volatile security definer set search_path = public as $$
  delete from public.login_failures where email = lower(trim(left(p_email, 320)))
$$;
revoke all on function public.login_begin(text, text) from public, anon, authenticated;
revoke all on function public.login_ok(text) from public, anon, authenticated;
grant execute on function public.login_begin(text, text) to service_role;
grant execute on function public.login_ok(text) to service_role;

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

-- Parent payment reports: one report per scout every 2 minutes, and at most 60 new reports
-- per trip an hour. Leaders confirming or rejecting a report aren't limited.
create or replace function public.limit_payment_reports() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.entered_by <> 'parent' then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if new.reported_at is not distinct from old.reported_at then
      return new; -- a leader reviewing it
    end if;
    if old.entered_by = 'parent' and old.reported_at > now() - interval '2 minutes' then
      raise exception 'You just reported this payment. Please wait a couple of minutes before changing it.' using errcode = 'P0001';
    end if;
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
