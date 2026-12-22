-- Signing up a scout who is already going no longer takes another spot, adds to the head count,
-- or asks the parent to pay again for a scout whose payment is already confirmed or reported.
-- pay_ids lists the sign-ups the parent is paying for now.
create or replace function public.public_signup(
  p_code text, p_scout_ids uuid[], p_typed_name text, p_parent_name text, p_parent_contact text)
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
    reg_ids := reg_ids || reg_id;
    names := names || typed;
    new_count := new_count + 1;
    owed := owed + 1;
    pay_ids := pay_ids || reg_id;
  end if;

  return jsonb_build_object('registration_ids', to_jsonb(reg_ids), 'names', to_jsonb(names),
                            'new_count', new_count,
                            -- Report a payment only against these, so a sibling's earlier report isn't overwritten.
                            'pay_ids', to_jsonb(pay_ids),
                            'amount_cents', e.cost_cents * owed);
end $$;

revoke all on function public.public_signup(text, uuid[], text, text, text) from public;
grant execute on function public.public_signup(text, uuid[], text, text, text) to anon, authenticated;
