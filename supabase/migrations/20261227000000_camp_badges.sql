-- Summer camp, part 2: the camp's merit badge schedule, and each scout's badge picks.
-- Families pick on their scout's private camp page (a long random link); leaders register
-- the picks on the council portal and mark each one Got in, Waitlist or Full.

alter table public.camps add column picks_due date;

-- Each camp scout's private camp page link. Cleared 60 days after camp.
-- random_code() needs pgcrypto, which lives in the extensions schema, so set the path here:
-- the default runs inside functions whose search_path is only public.
create or replace function public.camp_token() returns text
language sql volatile set search_path = public, extensions as $$ select public.random_code(32) $$;
alter table public.camp_scouts add column family_token text unique default public.camp_token();

-- The activity log never keeps parent contacts, portal links or camp page links
-- (set before any camp rows are added below, so no link is ever logged).
create or replace function public.log_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  who uuid := auth.uid();
  label text;
  row_data jsonb;
begin
  select name into label from public.accounts where id = who;
  row_data := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  row_data := row_data - 'parent_contact' - 'parent_name' - 'portal_url' - 'family_token';
  insert into public.activity_log (actor, actor_label, action, details)
  values (who, coalesce(label, case when who is null then 'event link' else 'unknown' end),
          tg_table_name || '.' || lower(tg_op), row_data);
  return null;
end $$;

-- Every scout signed up for a camp gets a camp row (and so a camp page link).
create or replace function public.camp_scout_row() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'going' and exists (select 1 from public.events e where e.id = new.event_id and e.event_type = 'camp') then
    insert into public.camp_scouts (registration_id) values (new.id) on conflict (registration_id) do nothing;
  end if;
  return null;
end $$;
revoke all on function public.camp_scout_row() from public, anon, authenticated;

create trigger camp_scout_row after insert or update of status on public.registrations
  for each row execute function public.camp_scout_row();

insert into public.camp_scouts (registration_id)
select r.id from public.registrations r join public.events e on e.id = r.event_id
where e.event_type = 'camp' and r.status = 'going'
on conflict (registration_id) do nothing;
update public.camp_scouts set family_token = public.camp_token() where family_token is null;

-- Class periods, in order (sort 1, 2, 3 ...).
create table public.camp_periods (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.camps (event_id) on delete cascade,
  sort int not null check (sort between 1 and 12),
  label text not null check (char_length(label) between 1 and 40),
  unique (event_id, sort)
);

create table public.camp_badges (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.camps (event_id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  prereq boolean not null default false,
  min_age int check (min_age is null or min_age between 5 and 21),
  fee_cents int not null default 0 check (fee_cents between 0 and 100000),
  note text check (note is null or char_length(note) <= 120)
);
create unique index camp_badges_name on public.camp_badges (event_id, lower(name));

-- When a badge is taught: a start period, 1 or 2 periods long, all week or half the week.
create table public.camp_offerings (
  id uuid primary key default gen_random_uuid(),
  badge_id uuid not null references public.camp_badges (id) on delete cascade,
  period_id uuid not null references public.camp_periods (id) on delete cascade,
  span int not null default 1 check (span in (1, 2)),
  days text not null default 'all' check (days in ('all', 'mon_tue', 'wed_thu')),
  note text check (note is null or char_length(note) <= 60),
  unique (badge_id, period_id, days)
);
create index camp_offerings_period on public.camp_offerings (period_id);

-- A scout's pick. Full picks are kept, so families and leaders can see what didn't work out.
create table public.camp_picks (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null references public.camp_scouts (registration_id) on delete cascade,
  -- No action (not cascade): a class that scouts picked can't be removed from the schedule.
  offering_id uuid not null references public.camp_offerings (id),
  status text not null default 'picked' check (status in ('picked', 'got_in', 'waitlist', 'full')),
  changed_by uuid references public.accounts (id) on delete set null,
  by_family boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index camp_picks_registration on public.camp_picks (registration_id);
create index camp_picks_offering on public.camp_picks (offering_id);

-- Do two classes meet at the same time? (overlapping periods on overlapping days)
create or replace function public.camp_overlaps(a uuid, b uuid) returns boolean
language sql stable set search_path = public as $$
  select exists (
    select 1
    from public.camp_offerings oa join public.camp_periods pa on pa.id = oa.period_id,
         public.camp_offerings ob join public.camp_periods pb on pb.id = ob.period_id
    where oa.id = a and ob.id = b and pa.event_id = pb.event_id
      and pa.sort <= pb.sort + ob.span - 1 and pb.sort <= pa.sort + oa.span - 1
      and (oa.days = 'all' or ob.days = 'all' or oa.days = ob.days));
$$;

-- Keep picks consistent: the class is part of this scout's camp, and live picks never overlap.
create or replace function public.camp_pick_check() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  o record;
  clash text;
begin
  select p.event_id, p.sort, off.span into o
  from public.camp_offerings off join public.camp_periods p on p.id = off.period_id
  where off.id = new.offering_id;
  if o.event_id is null or o.event_id is distinct from (select r.event_id from public.registrations r where r.id = new.registration_id) then
    raise exception 'That class is not part of this camp.';
  end if;
  if o.span = 2 and not exists (select 1 from public.camp_periods where event_id = o.event_id and sort = o.sort + 1) then
    raise exception 'That class needs two periods, but it is in the last period.';
  end if;
  if new.status <> 'full' then
    -- One change at a time per scout, so two quick taps can't both slip in.
    perform pg_advisory_xact_lock(hashtextextended(new.registration_id::text, 0));
    select b.name into clash
    from public.camp_picks k
    join public.camp_offerings ko on ko.id = k.offering_id
    join public.camp_badges b on b.id = ko.badge_id
    where k.registration_id = new.registration_id and k.id <> new.id and k.status <> 'full'
      and public.camp_overlaps(k.offering_id, new.offering_id)
    limit 1;
    if clash is not null then
      raise exception 'That time is already taken by %.', clash;
    end if;
  end if;
  new.changed_by := auth.uid();
  new.by_family := auth.uid() is null;
  if tg_op = 'UPDATE' then
    new.created_at := old.created_at;
    new.updated_at := now();
  end if;
  return new;
end $$;
revoke all on function public.camp_pick_check() from public, anon, authenticated;

create trigger camp_pick_check before insert or update on public.camp_picks
  for each row execute function public.camp_pick_check();

create trigger log_camp_picks after insert or update or delete on public.camp_picks
  for each row execute function public.log_change();


alter table public.camp_periods enable row level security;
alter table public.camp_badges enable row level security;
alter table public.camp_offerings enable row level security;
alter table public.camp_picks enable row level security;
create policy "leaders all camp periods" on public.camp_periods for all to authenticated
  using (public.is_leader()) with check (public.is_leader());
create policy "leaders all camp badges" on public.camp_badges for all to authenticated
  using (public.is_leader()) with check (public.is_leader());
create policy "leaders all camp offerings" on public.camp_offerings for all to authenticated
  using (public.is_leader()) with check (public.is_leader());
create policy "leaders all camp picks" on public.camp_picks for all to authenticated
  using (public.is_leader()) with check (public.is_leader());

revoke all on public.camp_periods, public.camp_badges, public.camp_offerings, public.camp_picks from anon;
grant select, insert, update, delete on public.camp_periods, public.camp_badges, public.camp_offerings, public.camp_picks to authenticated;

-- Pick a class for a scout. Picks (not yet registered) that clash with it are replaced;
-- a class already registered (Got in or Waitlist) is never replaced.
-- Runs with the caller's rights: leaders go through row-level security.
create or replace function public.camp_pick(p_registration uuid, p_offering uuid) returns uuid
language plpgsql security invoker set search_path = public as $$
declare
  locked text;
  new_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_registration::text, 0));
  select b.name into locked
  from public.camp_picks k
  join public.camp_offerings ko on ko.id = k.offering_id
  join public.camp_badges b on b.id = ko.badge_id
  where k.registration_id = p_registration and k.status in ('got_in', 'waitlist')
    and public.camp_overlaps(k.offering_id, p_offering)
  limit 1;
  if locked is not null then
    raise exception 'That time already has % registered. Ask a leader if it needs to change.', locked;
  end if;
  delete from public.camp_picks k
  where k.registration_id = p_registration and k.status = 'picked' and public.camp_overlaps(k.offering_id, p_offering);
  insert into public.camp_picks (registration_id, offering_id) values (p_registration, p_offering) returning id into new_id;
  return new_id;
end $$;
revoke all on function public.camp_pick(uuid, uuid) from public, anon;
grant execute on function public.camp_pick(uuid, uuid) to authenticated;

-- The registration a camp page link belongs to (only while the scout is signed up).
create or replace function public.camp_family_registration(p_token text) returns uuid
language sql stable security definer set search_path = public as $$
  select cs.registration_id
  from public.camp_scouts cs join public.registrations r on r.id = cs.registration_id
  where p_token is not null and char_length(p_token) between 24 and 64
    and cs.family_token = p_token and r.status = 'going';
$$;
revoke all on function public.camp_family_registration(text) from public, anon, authenticated;

-- A family's camp page: their scout only, the badge schedule, and their picks.
create or replace function public.public_camp_family(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  reg uuid := public.camp_family_registration(p_token);
  r public.registrations;
  e public.events;
  c public.camps;
  cs public.camp_scouts;
  sc public.scouts;
  state text;
begin
  if reg is null then return null; end if;
  select * into r from public.registrations where id = reg;
  select * into e from public.events where id = r.event_id;
  if e.event_type <> 'camp' or e.status = 'draft' then return null; end if;
  select * into c from public.camps where event_id = e.id;
  select * into cs from public.camp_scouts where registration_id = reg;
  select * into sc from public.scouts where id = r.scout_id;
  state := case
    when e.status = 'cancelled' or public.event_is_archived(e) or e.ends_on < public.troop_today() then 'ended'
    when c.badges_open_on is not null and c.badges_open_on > public.troop_today() then 'not_yet'
    when c.picks_due is not null and c.picks_due < public.troop_today() then 'closed'
    else 'open' end;
  return jsonb_build_object(
    'scout', coalesce(sc.first_name || ' ' || left(sc.last_name, 1) || '.', r.typed_name),
    'title', e.title, 'starts_on', e.starts_on, 'ends_on', e.ends_on,
    'state', state, 'opens_on', c.badges_open_on, 'picks_due', c.picks_due,
    'deposit_paid', cs.deposit_paid_on is not null, 'paid_in_full', cs.paid_in_full_on is not null,
    'portal_url', cs.portal_url,
    'periods', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'sort', p.sort, 'label', p.label) order by p.sort)
      from public.camp_periods p where p.event_id = e.id), '[]'::jsonb),
    'badges', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'name', b.name, 'prereq', b.prereq,
        'min_age', b.min_age, 'fee_cents', b.fee_cents, 'note', b.note) order by lower(b.name))
      from public.camp_badges b where b.event_id = e.id), '[]'::jsonb),
    'offerings', coalesce((select jsonb_agg(jsonb_build_object('id', o.id, 'badge_id', o.badge_id, 'period_id', o.period_id,
        'span', o.span, 'days', o.days, 'note', o.note))
      from public.camp_offerings o join public.camp_periods p on p.id = o.period_id where p.event_id = e.id), '[]'::jsonb),
    'picks', coalesce((select jsonb_agg(jsonb_build_object('id', k.id, 'offering_id', k.offering_id, 'status', k.status) order by k.created_at)
      from public.camp_picks k where k.registration_id = reg), '[]'::jsonb));
end $$;
revoke all on function public.public_camp_family(text) from public;
grant execute on function public.public_camp_family(text) to anon, authenticated;

-- Can this family change picks now? Raises a message written for parents if not.
-- After the picks-due date, only a period whose class was full can be picked again.
create or replace function public.camp_family_can_pick(reg uuid, p_offering uuid) returns void
language plpgsql stable security definer set search_path = public as $$
declare
  e public.events;
  c public.camps;
begin
  select ev.* into e from public.events ev join public.registrations r on r.event_id = ev.id where r.id = reg;
  select * into c from public.camps where event_id = e.id;
  if e.status <> 'open' or public.event_is_archived(e) or e.ends_on < public.troop_today() then
    raise exception 'Badge picks for this camp are closed.';
  end if;
  if c.badges_open_on is not null and c.badges_open_on > public.troop_today() then
    raise exception 'Badge picks open on %.', to_char(c.badges_open_on, 'FMMon FMDD');
  end if;
  if c.picks_due is not null and c.picks_due < public.troop_today() and not (
    p_offering is not null and exists (
      -- Any class in the same period(s) as a full one, whatever the days.
      select 1
      from public.camp_picks k
      join public.camp_offerings fo on fo.id = k.offering_id join public.camp_periods fp on fp.id = fo.period_id,
           public.camp_offerings no join public.camp_periods np on np.id = no.period_id
      where k.registration_id = reg and k.status = 'full' and no.id = p_offering
        and fp.sort <= np.sort + no.span - 1 and np.sort <= fp.sort + fo.span - 1)) then
    raise exception 'Badge picks closed on %. Message a leader if something needs to change.', to_char(c.picks_due, 'FMMon FMDD');
  end if;
end $$;
revoke all on function public.camp_family_can_pick(uuid, uuid) from public, anon, authenticated;

create or replace function public.public_camp_pick(p_token text, p_offering uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  reg uuid := public.camp_family_registration(p_token);
begin
  if reg is null then raise exception 'This camp page link is no longer active. Ask a leader for a new one.'; end if;
  perform public.camp_family_can_pick(reg, p_offering);
  perform public.camp_pick(reg, p_offering);
  return public.public_camp_family(p_token);
end $$;
revoke all on function public.public_camp_pick(text, uuid) from public;
grant execute on function public.public_camp_pick(text, uuid) to anon, authenticated;

-- Clear a pick that hasn't been registered yet.
create or replace function public.public_camp_unpick(p_token text, p_pick uuid) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  reg uuid := public.camp_family_registration(p_token);
begin
  if reg is null then raise exception 'This camp page link is no longer active. Ask a leader for a new one.'; end if;
  perform public.camp_family_can_pick(reg, null);
  delete from public.camp_picks where id = p_pick and registration_id = reg and status = 'picked';
  return public.public_camp_family(p_token);
end $$;
revoke all on function public.public_camp_unpick(text, uuid) from public;
grant execute on function public.public_camp_unpick(text, uuid) to anon, authenticated;

-- Save the camp's schedule (periods, badges and when each is taught) in one go.
-- Rows are matched by period number, badge name and time, so picks keep pointing at their class.
-- A class that scouts have already picked can't be removed or changed in length.
create or replace function public.save_camp_schedule(p_event uuid, p_schedule jsonb, p_source text) returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  n_periods int;
  stuck text;
  who uuid := auth.uid();
begin
  if not public.is_leader() then raise exception 'Only leaders can change the camp schedule.'; end if;
  if not exists (select 1 from public.camps where event_id = p_event) then
    raise exception 'Save the camp prices first.';
  end if;
  n_periods := jsonb_array_length(coalesce(p_schedule->'periods', '[]'::jsonb));
  if n_periods < 1 or n_periods > 12 then raise exception 'A schedule needs 1 to 12 class periods.'; end if;
  if jsonb_array_length(coalesce(p_schedule->'badges', '[]'::jsonb)) > 200 then raise exception 'That is more than 200 badges.'; end if;

  drop table if exists want_badge, want_offering;
  create temp table want_badge (name text, prereq boolean, min_age int, fee_cents int, note text) on commit drop;
  insert into want_badge
  select trim(b->>'name'), coalesce((b->>'prereq')::boolean, false), (b->>'min_age')::int,
         coalesce((b->>'fee_cents')::int, 0), nullif(trim(b->>'note'), '')
  from jsonb_array_elements(p_schedule->'badges') b;
  if exists (select 1 from want_badge group by lower(name) having count(*) > 1) then
    raise exception 'Each badge can only be listed once: %.', (select min(name) from want_badge group by lower(name) having count(*) > 1 limit 1);
  end if;

  create temp table want_offering (badge text, sort int, span int, days text, note text) on commit drop;
  insert into want_offering
  select distinct on (lower(trim(b->>'name')), (o->>'period')::int, coalesce(o->>'days', 'all')) lower(trim(b->>'name')), (o->>'period')::int, coalesce((o->>'span')::int, 1), coalesce(o->>'days', 'all'), nullif(trim(o->>'note'), '')
  from jsonb_array_elements(p_schedule->'badges') b, jsonb_array_elements(coalesce(b->'offerings', '[]'::jsonb)) o;
  if exists (select 1 from want_offering where sort < 1 or sort > n_periods or (span = 2 and sort = n_periods)) then
    raise exception 'A class is set in a period that is not on the schedule.';
  end if;

  -- Classes that would go away or change length, but already have picks.
  select string_agg(distinct b.name || ' (' || p.label || ')', ', ') into stuck
  from public.camp_offerings o
  join public.camp_badges b on b.id = o.badge_id
  join public.camp_periods p on p.id = o.period_id
  where b.event_id = p_event
    and exists (select 1 from public.camp_picks k where k.offering_id = o.id)
    and not exists (select 1 from want_offering w where w.badge = lower(b.name) and w.sort = p.sort and w.days = o.days and w.span = o.span);
  if stuck is not null then
    raise exception 'Scouts already picked these, so keep them on the schedule: %.', stuck;
  end if;

  insert into public.camp_periods (event_id, sort, label)
  select p_event, i::int, trim(x->>'label')
  from jsonb_array_elements(p_schedule->'periods') with ordinality as t(x, i)
  on conflict (event_id, sort) do update set label = excluded.label;
  delete from public.camp_periods where event_id = p_event and sort > n_periods;

  insert into public.camp_badges (event_id, name, prereq, min_age, fee_cents, note)
  select p_event, name, prereq, min_age, fee_cents, note from want_badge
  on conflict (event_id, lower(name)) do update
    set name = excluded.name, prereq = excluded.prereq, min_age = excluded.min_age, fee_cents = excluded.fee_cents, note = excluded.note;
  delete from public.camp_badges b where b.event_id = p_event and not exists (select 1 from want_badge w where lower(w.name) = lower(b.name));

  delete from public.camp_offerings o using public.camp_badges b, public.camp_periods p
  where b.id = o.badge_id and p.id = o.period_id and b.event_id = p_event
    and not exists (select 1 from want_offering w where w.badge = lower(b.name) and w.sort = p.sort and w.days = o.days);
  insert into public.camp_offerings (badge_id, period_id, span, days, note)
  select b.id, p.id, w.span, w.days, w.note
  from want_offering w
  join public.camp_badges b on b.event_id = p_event and lower(b.name) = w.badge
  join public.camp_periods p on p.event_id = p_event and p.sort = w.sort
  on conflict (badge_id, period_id, days) do update set span = excluded.span, note = excluded.note;

  insert into public.activity_log (actor, actor_label, action, details)
  values (who, coalesce((select name from public.accounts where id = who), 'unknown'), 'camp_schedule.save',
          jsonb_build_object('event_id', p_event, 'source', left(p_source, 120), 'periods', n_periods,
                             'badges', (select count(*) from want_badge), 'classes', (select count(*) from want_offering)));
  return jsonb_build_object('periods', n_periods, 'badges', (select count(*) from want_badge), 'classes', (select count(*) from want_offering));
end $$;
revoke all on function public.save_camp_schedule(uuid, jsonb, text) from public, anon;
grant execute on function public.save_camp_schedule(uuid, jsonb, text) to authenticated;

-- The daily job also clears camp page links 60 days after camp ends.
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

  insert into public.backup_log (kind, ok, message)
  values ('keepalive', true, archived || ' event(s) archived, ' || cleared || ' parent contact(s) cleared, '
    || boards || ' old board record(s) removed, ' || links || ' camp link(s) cleared');
  return jsonb_build_object('archived', archived, 'contacts_cleared', cleared, 'boards_removed', boards, 'portal_links_cleared', links);
end $$;
revoke all on function public.daily_maintenance() from public, anon, authenticated;
grant execute on function public.daily_maintenance() to service_role;
