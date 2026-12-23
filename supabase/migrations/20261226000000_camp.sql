-- Summer camp, part 1: a camp is an event of type 'camp' with camp prices,
-- and each scout's council Parent Portal link and payment ticks.
-- Families pay on the council's Parent Portal, not through the troop, so camp events cost 0 here.

alter table public.events drop constraint if exists events_event_type_check;
alter table public.events add constraint events_event_type_check
  check (event_type in ('campout', 'hike', 'paddling', 'service', 'other', 'camp'));

-- Camp prices and dates (one row per camp event).
create table public.camps (
  event_id uuid primary key references public.events (id) on delete cascade,
  deposit_cents int not null default 0 check (deposit_cents between 0 and 500000),
  deposit_due date,
  early_cents int not null default 0 check (early_cents between 0 and 500000),
  early_by date,
  regular_cents int not null default 0 check (regular_cents between 0 and 500000),
  tte_cents int not null default 0 check (tte_cents between 0 and 500000),
  badges_open_on date,
  updated_at timestamptz not null default now()
);

-- One row per scout signed up for a camp.
create table public.camp_scouts (
  registration_id uuid primary key references public.registrations (id) on delete cascade,
  portal_url text check (portal_url is null or (portal_url ~ '^https://[^\s<>"]+$' and char_length(portal_url) <= 300)),
  link_sent_on date,
  deposit_paid_on date,
  paid_in_full_on date,
  trail_to_eagle boolean not null default false,
  note text check (note is null or char_length(note) <= 200),
  updated_at timestamptz not null default now()
);

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger touch_camps before update on public.camps
  for each row execute function public.touch_updated_at();
create trigger touch_camp_scouts before update on public.camp_scouts
  for each row execute function public.touch_updated_at();

-- The activity log never keeps portal links (they are cleared 60 days after camp).
create or replace function public.log_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  who uuid := auth.uid();
  label text;
  row_data jsonb;
begin
  select name into label from public.accounts where id = who;
  row_data := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  -- Never copy parent contact details or council portal links into the log.
  row_data := row_data - 'parent_contact' - 'parent_name' - 'portal_url';
  insert into public.activity_log (actor, actor_label, action, details)
  values (who, coalesce(label, case when who is null then 'event link' else 'unknown' end),
          tg_table_name || '.' || lower(tg_op), row_data);
  return null;
end $$;

create trigger log_camps after insert or update or delete on public.camps
  for each row execute function public.log_change();
create trigger log_camp_scouts after insert or update or delete on public.camp_scouts
  for each row execute function public.log_change();

alter table public.camps enable row level security;
alter table public.camp_scouts enable row level security;
create policy "leaders all camps" on public.camps for all to authenticated
  using (public.is_leader()) with check (public.is_leader());
create policy "leaders all camp scouts" on public.camp_scouts for all to authenticated
  using (public.is_leader()) with check (public.is_leader());

revoke all on public.camps, public.camp_scouts from anon;
grant select, insert, update, delete on public.camps, public.camp_scouts to authenticated;

-- The parent page shows camp prices and due dates (never portal links).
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

-- The daily job also clears portal links 60 days after camp ends.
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

  update public.camp_scouts cs set portal_url = null
  from public.registrations r join public.events e on e.id = r.event_id
  where r.id = cs.registration_id and e.ends_on < public.troop_today() - 60 and cs.portal_url is not null;
  get diagnostics links = row_count;

  insert into public.backup_log (kind, ok, message)
  values ('keepalive', true, archived || ' event(s) archived, ' || cleared || ' parent contact(s) cleared, '
    || boards || ' old board record(s) removed, ' || links || ' camp portal link(s) cleared');
  return jsonb_build_object('archived', archived, 'contacts_cleared', cleared, 'boards_removed', boards, 'portal_links_cleared', links);
end $$;
revoke all on function public.daily_maintenance() from public, anon, authenticated;
grant execute on function public.daily_maintenance() to service_role;
