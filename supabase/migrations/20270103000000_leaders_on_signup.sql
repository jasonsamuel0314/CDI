-- Leaders say they're going while signing their kids up, on the parent trip page. They pick
-- their name from the leader list (no check, by the troop's choice); leaders see who was added
-- from the link and can remove a wrong one. Also lets parents fix a forgotten family count.
alter table public.adult_signups add column source text not null default 'leader' check (source in ('leader', 'link'));

-- Scouts signed up together on the link share a group, so a family's count is kept once.
alter table public.registrations add column signup_group uuid;
update public.registrations r set signup_group = g.id
from (select event_id, created_at, gen_random_uuid() as id from public.registrations
      where source = 'link' group by event_id, created_at) g
where r.source = 'link' and r.event_id = g.event_id and r.created_at = g.created_at;

-- The value the sign-up page sends for "this leader": tied to the trip, so the page never sees
-- account ids.
create or replace function public.leader_pick(p_event uuid, p_account uuid) returns text
language sql immutable set search_path = public as $$
  select left(encode(extensions.digest(p_event::text || ':' || p_account::text, 'sha256'), 'hex'), 24)
$$;

-- "Brian Shovlin" -> "Brian S."
create or replace function public.short_name(n text) returns text
language sql immutable set search_path = public as $$
  select case when position(' ' in trim(n)) = 0 then trim(n)
              else split_part(trim(n), ' ', 1) || ' ' || left(regexp_replace(trim(n), '^.* ', ''), 1) || '.' end
$$;

-- Leader names for the sign-up page's "I'm a leader" list. Names only; open trips only; not camp.
create or replace function public.public_trip_leaders(p_code text)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  e public.events;
begin
  select * into e from public.events where public_code = p_code;
  if not found or e.status <> 'open' or public.event_is_archived(e) or e.event_type = 'camp' then
    return '[]'::jsonb;
  end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', public.leader_pick(e.id, a.id), 'name', a.name) order by a.name)
                   from public.accounts a where a.status = 'active'), '[]'::jsonb);
end $$;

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
    'guests_allowed', e.guests_allowed,
    'leaders_going', coalesce((select jsonb_agg(public.short_name(ac.name) order by ac.name)
                               from public.adult_signups lg join public.accounts ac on ac.id = lg.account_id
                               where lg.event_id = e.id), '[]'::jsonb), 'outside_cents', e.outside_cents, 'outside_payee', e.outside_payee, 'outside_url', e.outside_url,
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

drop function public.public_signup(text, uuid[], text, text, text, int);
create or replace function public.public_signup(
  p_code text, p_scout_ids uuid[], p_typed_name text, p_parent_name text, p_parent_contact text,
  p_guests int default 0, p_leader text default null)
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
  leader_name text;
  leader_signup uuid;
  guests_updated boolean := false;
  leader_id uuid;
  grp uuid := gen_random_uuid();
  fam_total int;
  guests_existing int := 0;
begin
  select * into e from public.events where public_code = p_code for update;
  if not found or e.status <> 'open' or public.event_is_archived(e) then
    raise exception 'This event is not taking sign-ups.' using errcode = 'P0001';
  end if;
  if e.signup_deadline is not null and e.signup_deadline < public.troop_today() then
    raise exception 'Sign-ups for this event have closed.' using errcode = 'P0001';
  end if;
  if p_leader is not null and e.event_type <> 'camp' then
    select id, name into leader_id, leader_name from public.accounts
    where status = 'active' and public.leader_pick(e.id, id) = p_leader;
    if leader_name is null then
      raise exception 'Pick your name from the leader list.' using errcode = 'P0001';
    end if;
  end if;
  if coalesce(array_length(p_scout_ids, 1), 0) + (case when typed is null then 0 else 1 end) = 0 and leader_name is null then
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
      insert into public.registrations (event_id, scout_id, parent_name, parent_contact, source, signup_group)
      values (e.id, sid, nullif(trim(left(p_parent_name, 80)), ''), nullif(trim(left(p_parent_contact, 120)), ''), 'link', grp)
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
    insert into public.registrations (event_id, typed_name, parent_name, parent_contact, source, signup_group)
    values (e.id, typed, nullif(trim(left(p_parent_name, 80)), ''), nullif(trim(left(p_parent_contact, 120)), ''), 'link', grp)
    returning id into reg_id;
    new_ids := new_ids || reg_id;
    reg_ids := reg_ids || reg_id;
    names := names || typed;
    new_count := new_count + 1;
    owed := owed + 1;
    pay_ids := pay_ids || reg_id;
  end if;

  -- Family members coming along (a parent, a sibling), counted once per family: the scouts
  -- picked now plus anyone signed up together with them before. The count goes on the first
  -- scout picked. A family that already has a count keeps it (a leader can change it), so the
  -- public link can add a forgotten count but never change or wipe one, and it's never doubled.
  if not e.guests_allowed or coalesce(array_length(reg_ids, 1), 0) = 0 then
    v_guests := 0;
  else
    select coalesce(sum(r.guests), 0) into fam_total from public.registrations r
    where r.event_id = e.id and r.status = 'going'
      and (r.id = any (reg_ids)
           or r.signup_group in (select x.signup_group from public.registrations x
                                 where x.id = any (reg_ids) and x.signup_group is not null));
    if v_guests > 0 and fam_total = 0 then
      update public.registrations set guests = v_guests where id = reg_ids[1];
      guests_updated := coalesce(array_length(new_ids, 1), 0) = 0;
    else
      if v_guests > 0 then guests_existing := fam_total; end if;
      v_guests := 0;
    end if;
  end if;

  -- A leader going too: picked by name (no check, by the troop's choice). Added for the whole
  -- trip; a leader already going keeps the parts they chose. Marked as from the link.
  if leader_name is not null then
    insert into public.adult_signups (event_id, account_id, source) values (e.id, leader_id, 'link')
    on conflict (event_id, account_id) do nothing
    returning id into leader_signup;
    if leader_signup is not null then
      insert into public.adult_signup_parts (adult_signup_id, event_part_id)
      select leader_signup, p.id from public.event_parts p where p.event_id = e.id;
    end if;
  end if;

  return jsonb_build_object('registration_ids', to_jsonb(reg_ids), 'names', to_jsonb(names),
                            'new_count', new_count,
                            -- Report a payment only against these, so a sibling's earlier report isn't overwritten.
                            'pay_ids', to_jsonb(pay_ids),
                            'amount_cents', e.cost_cents * owed,
                            'guests', v_guests, 'guests_updated', guests_updated, 'guests_existing', guests_existing,
                            'leader_name', leader_name);
end $$;

revoke all on function public.short_name(text) from public;
revoke all on function public.leader_pick(uuid, uuid) from public;
revoke all on function public.public_trip_leaders(text) from public;
revoke all on function public.public_event(text) from public;
revoke all on function public.public_signup(text, uuid[], text, text, text, int, text) from public;
grant execute on function public.public_trip_leaders(text) to anon, authenticated;
grant execute on function public.public_event(text) to anon, authenticated;
grant execute on function public.public_signup(text, uuid[], text, text, text, int, text) to anon, authenticated;
