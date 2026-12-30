-- Trips with a cost the troop doesn't collect (a ticket at the box office, a camporee fee on the
-- council website), shown to parents for information only; and optional start and end times
-- for one-night events like a hockey game.
alter table public.events
  add column outside_cents int not null default 0 check (outside_cents between 0 and 100000),
  add column outside_payee text check (outside_payee is null or char_length(outside_payee) between 1 and 80),
  add column outside_url text check (outside_url is null or (outside_url ~ '^https://[^\s<>"]+$' and char_length(outside_url) <= 300)),
  add column starts_at time,
  add column ends_at time,
  add constraint events_outside_payee check (outside_cents = 0 or outside_payee is not null),
  add constraint events_end_time check (
    ends_at is null or (starts_at is not null and (ends_on > starts_on or ends_at > starts_at)));

-- The parent page also shows the times and the cost paid somewhere else.
create or replace function public.public_event(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  e public.events;
  s public.settings;
  c public.camps;
  going int;
  leader text;
  state text;
begin
  select * into e from public.events where public_code = p_code;
  if e.id is null or e.status = 'draft' then
    return null;
  end if;
  select * into s from public.settings where id = 1;
  if e.status = 'cancelled' then
    return jsonb_build_object('state', 'cancelled', 'title', e.title, 'troop_name', s.troop_name, 'troop_place', s.troop_place);
  end if;
  if public.event_is_archived(e) then
    return jsonb_build_object('state', 'ended', 'troop_name', s.troop_name, 'troop_place', s.troop_place);
  end if;
  select count(*) into going from public.registrations r where r.event_id = e.id and r.status = 'going';
  select name into leader from public.accounts where id = e.leader_in_charge;
  if e.event_type = 'camp' then
    select * into c from public.camps where event_id = e.id;
  end if;
  state := case
    when e.signup_deadline is not null and e.signup_deadline < public.troop_today() then 'closed'
    when e.max_scouts is not null and going >= e.max_scouts then 'full'
    else 'open' end;
  return jsonb_build_object(
    'state', state,
    'title', e.title, 'event_type', e.event_type, 'description', e.description,
    'location', e.location, 'starts_on', e.starts_on, 'ends_on', e.ends_on,
    'meet_details', e.meet_details, 'cost_cents', e.cost_cents,
    'starts_at', to_char(e.starts_at, 'HH24:MI'), 'ends_at', to_char(e.ends_at, 'HH24:MI'),
    'outside_cents', e.outside_cents, 'outside_payee', e.outside_payee, 'outside_url', e.outside_url,
    'signup_deadline', e.signup_deadline, 'what_to_bring', e.what_to_bring,
    'leader_name', leader, 'going', going,
    'spots_left', case when e.max_scouts is null then null else greatest(e.max_scouts - going, 0) end,
    'venmo_username', s.venmo_username, 'zelle_contact', s.zelle_contact,
    'troop_name', s.troop_name, 'troop_place', s.troop_place,
    'camp', case when c.event_id is null then null else jsonb_build_object(
      'deposit_cents', c.deposit_cents, 'deposit_due', c.deposit_due,
      'early_cents', c.early_cents, 'early_by', c.early_by,
      'regular_cents', c.regular_cents, 'tte_cents', c.tte_cents,
      'badges_open_on', c.badges_open_on) end);
end $$;

-- Subscribed calendars show the times too.
create or replace function public.public_calendar(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  ok boolean;
begin
  select exists (select 1 from public.settings where calendar_token = p_token and length(p_token) >= 16) into ok;
  if not ok then
    return null;
  end if;
  return jsonb_build_object(
    'troop_name', (select troop_name from public.settings limit 1),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'code', e.public_code,
        'title', e.title,
        'location', e.location,
        'meet_details', e.meet_details,
        'starts_on', e.starts_on,
        'ends_on', e.ends_on,
        'starts_at', to_char(e.starts_at, 'HH24:MI'),
        'ends_at', to_char(e.ends_at, 'HH24:MI'),
        'cancelled', e.status = 'cancelled',
        'ended', public.event_is_archived(e)
      ) order by e.starts_on)
      from public.events e
      where e.status <> 'draft' and e.ends_on >= public.troop_today() - 90
    ), '[]'::jsonb)
  );
end $$;

revoke all on function public.public_event(text) from public;
revoke all on function public.public_calendar(text) from public;
grant execute on function public.public_event(text) to anon, authenticated;
grant execute on function public.public_calendar(text) to anon, authenticated;
