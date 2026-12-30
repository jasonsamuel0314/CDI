-- Family members (a mom, dad or sibling) can come on some trips, like a hockey game. A leader
-- turns it on per trip; parents give a count when they sign up, with no names. They're only
-- counted, never charged, and don't take scout spots.
alter table public.events add column guests_allowed boolean not null default false;
alter table public.registrations add column guests smallint not null default 0 check (guests between 0 and 10);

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
    'guests_allowed', e.guests_allowed, 'outside_cents', e.outside_cents, 'outside_payee', e.outside_payee, 'outside_url', e.outside_url,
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

drop function public.public_signup(text, uuid[], text, text, text);
create or replace function public.public_signup(
  p_code text, p_scout_ids uuid[], p_typed_name text, p_parent_name text, p_parent_contact text,
  p_guests int default 0)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  e public.events;
  going int;
  wanted int;
  sid uuid;
  reg_id uuid;
  reg_ids uuid[] := '{}';
  names text[] := '{}';
  typed text := nullif(trim(coalesce(p_typed_name, '')), '');
  new_count int := 0;
  owed int := 0;
  pay_ids uuid[] := '{}';
  v_guests int := least(greatest(coalesce(p_guests, 0), 0), 10);
  new_ids uuid[] := '{}';
begin
  select * into e from public.events where public_code = p_code for update;
  if not found or e.status <> 'open' or public.event_is_archived(e) then
    raise exception 'This event is not taking sign-ups.' using errcode = 'P0001';
  end if;
  if e.signup_deadline is not null and e.signup_deadline < public.troop_today() then
    raise exception 'Sign-ups for this event have closed.' using errcode = 'P0001';
  end if;
  if coalesce(array_length(p_scout_ids, 1), 0) + (case when typed is null then 0 else 1 end) = 0 then
    raise exception 'Choose at least one scout.' using errcode = 'P0001';
  end if;
  if coalesce(array_length(p_scout_ids, 1), 0) > 6 then
    raise exception 'Sign up at most 6 scouts at a time.' using errcode = 'P0001';
  end if;
  if typed is not null and char_length(typed) > 80 then
    raise exception 'That name is too long.' using errcode = 'P0001';
  end if;

  -- Only scouts not already going take a new spot.
  select count(*) into going from public.registrations where event_id = e.id and status = 'going';
  select count(distinct sid2) into wanted
    from unnest(coalesce(p_scout_ids, '{}')) as sid2
    where not exists (select 1 from public.registrations r
                      where r.event_id = e.id and r.scout_id = sid2 and r.status = 'going');
  wanted := wanted + (case when typed is null then 0 else 1 end);
  if e.max_scouts is not null and going + wanted > e.max_scouts then
    raise exception 'Sorry, this event is full.' using errcode = 'P0001';
  end if;

  foreach sid in array coalesce(p_scout_ids, '{}') loop
    if not exists (select 1 from public.scouts where id = sid and active) then
      raise exception 'Unknown scout.' using errcode = 'P0001';
    end if;
    select id into reg_id from public.registrations where event_id = e.id and scout_id = sid and status = 'going';
    if reg_id is null then
      insert into public.registrations (event_id, scout_id, parent_name, parent_contact, source)
      values (e.id, sid, nullif(trim(left(p_parent_name, 80)), ''), nullif(trim(left(p_parent_contact, 120)), ''), 'link')
      returning id into reg_id;
      new_count := new_count + 1;
      new_ids := new_ids || reg_id;
    end if;
    if reg_id = any (reg_ids) then
      reg_id := null;
      continue; -- the same scout picked twice
    end if;
    reg_ids := reg_ids || reg_id;
    -- Already paid (or reported paying) for this trip: nothing more to pay for this scout.
    if not exists (select 1 from public.payments p where p.registration_id = reg_id and p.status in ('confirmed', 'reported')) then
      owed := owed + 1;
      pay_ids := pay_ids || reg_id;
    end if;
    names := names || (select first_name || ' ' || left(last_name, 1) || '.' from public.scouts where id = sid);
    reg_id := null;
  end loop;

  if typed is not null then
    insert into public.registrations (event_id, typed_name, parent_name, parent_contact, source)
    values (e.id, typed, nullif(trim(left(p_parent_name, 80)), ''), nullif(trim(left(p_parent_contact, 120)), ''), 'link')
    returning id into reg_id;
    new_ids := new_ids || reg_id;
    reg_ids := reg_ids || reg_id;
    names := names || typed;
    new_count := new_count + 1;
    owed := owed + 1;
    pay_ids := pay_ids || reg_id;
  end if;

  -- Family members coming along (a parent, a sibling): saved once per sign-up, on its first newly
  -- signed-up scout, so siblings signed up together aren't counted twice. Scouts who were already
  -- going keep their count (a leader can change it), so signing up again can't wipe or double it.
  if not e.guests_allowed or coalesce(array_length(new_ids, 1), 0) = 0 then
    v_guests := 0;
  elsif v_guests > 0 then
    update public.registrations set guests = v_guests where id = new_ids[1];
  end if;

  return jsonb_build_object('registration_ids', to_jsonb(reg_ids), 'names', to_jsonb(names),
                            'new_count', new_count,
                            -- Report a payment only against these, so a sibling's earlier report isn't overwritten.
                            'pay_ids', to_jsonb(pay_ids),
                            'amount_cents', e.cost_cents * owed,
                            'guests', v_guests);
end $$;

revoke all on function public.public_event(text) from public;
revoke all on function public.public_signup(text, uuid[], text, text, text, int) from public;
grant execute on function public.public_event(text) to anon, authenticated;
grant execute on function public.public_signup(text, uuid[], text, text, text, int) to anon, authenticated;
