-- Troop 61 Events Tracker: initial schema
-- Security model:
--   * Leaders and admins sign in (Supabase Auth). Their access is enforced by row level security (RLS).
--   * Parents never sign in. They only reach a few SECURITY DEFINER functions (public_*), which
--     check the event link code and expose the bare minimum.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

-- "Today" for the troop (Stony Point, NY).
create or replace function public.troop_today() returns date
language sql stable as $$ select (now() at time zone 'America/New_York')::date $$;

-- Random, hard-to-guess link codes (no look-alike characters).
create or replace function public.random_code(len int default 10) returns text
language plpgsql volatile as $$
declare
  alphabet text := 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  bytes bytea := gen_random_bytes(len);
  result text := '';
begin
  for i in 0..len - 1 loop
    result := result || substr(alphabet, (get_byte(bytes, i) % length(alphabet)) + 1, 1);
  end loop;
  return result;
end $$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.settings (
  id int primary key default 1 check (id = 1),
  troop_name text not null default 'Troop 61',
  troop_place text not null default 'Stony Point, NY',
  venmo_username text not null default '',
  zelle_contact text not null default '',
  calendar_token text not null default public.random_code(24),
  updated_at timestamptz not null default now()
);
insert into public.settings (id) values (1);

create table public.accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 100),
  email text not null,
  phone text,
  member_id text,
  role text not null default 'leader' check (role in ('leader', 'admin')),
  status text not null default 'pending' check (status in ('pending', 'active', 'disabled')),
  approved_by uuid references public.accounts (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.scouts (
  id uuid primary key default gen_random_uuid(),
  first_name text not null check (char_length(first_name) between 1 and 60),
  last_name text not null check (char_length(last_name) between 1 and 60),
  patrol text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.events (
  id uuid primary key default gen_random_uuid(),
  public_code text not null unique default public.random_code(10),
  title text not null check (char_length(title) between 1 and 120),
  event_type text not null default 'campout'
    check (event_type in ('campout', 'hike', 'paddling', 'service', 'other')),
  description text,
  location text,
  starts_on date not null,
  ends_on date not null,
  meet_details text,
  cost_cents int not null default 0 check (cost_cents >= 0 and cost_cents <= 100000),
  signup_deadline date,
  max_scouts int check (max_scouts is null or max_scouts > 0),
  what_to_bring text,
  leader_in_charge uuid references public.accounts (id) on delete set null,
  status text not null default 'open' check (status in ('draft', 'open', 'cancelled')),
  auto_archive boolean not null default true,
  archived_at timestamptz,
  created_by uuid references public.accounts (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);

-- The parts of a trip that adults can sign up for ("Friday night", "Saturday day", ...).
create table public.event_parts (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  label text not null check (char_length(label) between 1 and 60),
  sort int not null default 0
);

create table public.registrations (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  scout_id uuid references public.scouts (id) on delete restrict,
  typed_name text check (typed_name is null or char_length(typed_name) between 1 and 80),
  parent_name text check (parent_name is null or char_length(parent_name) <= 80),
  parent_contact text check (parent_contact is null or char_length(parent_contact) <= 120),
  source text not null default 'link' check (source in ('link', 'leader')),
  status text not null default 'going' check (status in ('going', 'withdrawn')),
  created_at timestamptz not null default now(),
  check (scout_id is not null or typed_name is not null)
);
create unique index registrations_one_per_scout
  on public.registrations (event_id, scout_id) where status = 'going' and scout_id is not null;

-- One payment record per registration (its current state).
create table public.payments (
  id uuid primary key default gen_random_uuid(),
  registration_id uuid not null unique references public.registrations (id) on delete cascade,
  amount_cents int not null check (amount_cents >= 0),
  method text not null check (method in ('venmo', 'zelle', 'cash', 'check')),
  note text check (note is null or char_length(note) <= 200),
  status text not null check (status in ('reported', 'confirmed', 'not_received')),
  entered_by text not null check (entered_by in ('parent', 'leader')),
  reported_at timestamptz not null default now(),
  confirmed_by uuid references public.accounts (id) on delete set null,
  confirmed_at timestamptz
);

create table public.adult_signups (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events (id) on delete cascade,
  account_id uuid not null references public.accounts (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (event_id, account_id)
);

create table public.adult_signup_parts (
  adult_signup_id uuid not null references public.adult_signups (id) on delete cascade,
  event_part_id uuid not null references public.event_parts (id) on delete cascade,
  primary key (adult_signup_id, event_part_id)
);

create table public.activity_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor uuid,
  actor_label text not null,
  action text not null,
  details jsonb not null default '{}'::jsonb
);

create table public.backup_log (
  id bigint generated always as identity primary key,
  ran_at timestamptz not null default now(),
  kind text not null check (kind in ('keepalive', 'weekly', 'manual')),
  ok boolean not null,
  message text
);

create index on public.events (starts_on);
create index on public.registrations (event_id);
create index on public.event_parts (event_id);
create index on public.adult_signups (event_id);

-- ---------------------------------------------------------------------------
-- Roles
-- ---------------------------------------------------------------------------

create or replace function public.is_leader() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.accounts where id = auth.uid() and status = 'active')
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.accounts where id = auth.uid() and status = 'active' and role = 'admin')
$$;

-- An event is archived once a leader archives it, or automatically the day after it ends.
create or replace function public.event_is_archived(e public.events) returns boolean
language sql stable as $$
  select e.archived_at is not null or (e.auto_archive and e.ends_on < public.troop_today())
$$;

-- New sign-up => pending leader account. The very first account becomes an active admin,
-- so the troop can bootstrap the site.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  first boolean;
begin
  select not exists (select 1 from public.accounts) into first;
  insert into public.accounts (id, name, email, phone, member_id, role, status, approved_at)
  values (
    new.id,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'name'), ''), split_part(new.email, '@', 1)),
    new.email,
    nullif(trim(new.raw_user_meta_data ->> 'phone'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'member_id'), ''),
    case when first then 'admin' else 'leader' end,
    case when first then 'active' else 'pending' end,
    case when first then now() else null end
  );
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- Activity log triggers
-- ---------------------------------------------------------------------------

create or replace function public.log_change() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  who uuid := auth.uid();
  label text;
  row_data jsonb;
begin
  select name into label from public.accounts where id = who;
  row_data := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
  -- Never copy parent contact details into the log.
  row_data := row_data - 'parent_contact' - 'parent_name';
  insert into public.activity_log (actor, actor_label, action, details)
  values (who, coalesce(label, case when who is null then 'event link' else 'unknown' end),
          tg_table_name || '.' || lower(tg_op), row_data);
  return null;
end $$;

create trigger log_events after insert or update or delete on public.events
  for each row execute function public.log_change();
create trigger log_registrations after insert or update or delete on public.registrations
  for each row execute function public.log_change();
create trigger log_payments after insert or update or delete on public.payments
  for each row execute function public.log_change();
create trigger log_accounts after update or delete on public.accounts
  for each row execute function public.log_change();
create trigger log_scouts after insert or update or delete on public.scouts
  for each row execute function public.log_change();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------

alter table public.settings enable row level security;
alter table public.accounts enable row level security;
alter table public.scouts enable row level security;
alter table public.events enable row level security;
alter table public.event_parts enable row level security;
alter table public.registrations enable row level security;
alter table public.payments enable row level security;
alter table public.adult_signups enable row level security;
alter table public.adult_signup_parts enable row level security;
alter table public.activity_log enable row level security;
alter table public.backup_log enable row level security;

-- settings
create policy "leaders read settings" on public.settings for select to authenticated using (public.is_leader());
create policy "leaders update settings" on public.settings for update to authenticated
  using (public.is_leader()) with check (public.is_leader());

-- accounts: everyone signed in sees their own row; leaders see everyone; only admins change them.
create policy "read own account" on public.accounts for select to authenticated using (id = auth.uid());
create policy "leaders read accounts" on public.accounts for select to authenticated using (public.is_leader());
create policy "admins update accounts" on public.accounts for update to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "admins delete accounts" on public.accounts for delete to authenticated using (public.is_admin());

-- Leaders may edit their own name and phone, but never their own role or status.
create or replace function public.guard_account_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    if new.role is distinct from old.role or new.status is distinct from old.status
       or new.approved_by is distinct from old.approved_by or new.email is distinct from old.email then
      raise exception 'Only an admin can change roles or approvals';
    end if;
  end if;
  if old.id = auth.uid() and public.is_admin()
     and (new.role <> 'admin' or new.status <> 'active') then
    raise exception 'Admins cannot remove their own admin access';
  end if;
  return new;
end $$;
create trigger guard_account_update before update on public.accounts
  for each row execute function public.guard_account_update();
create policy "update own name and phone" on public.accounts for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- scouts, events, parts, registrations, payments: leaders do everything.
create policy "leaders all scouts" on public.scouts for all to authenticated
  using (public.is_leader()) with check (public.is_leader());

create policy "leaders read events" on public.events for select to authenticated using (public.is_leader());
create policy "leaders insert events" on public.events for insert to authenticated with check (public.is_leader());
create policy "leaders update events" on public.events for update to authenticated
  using (public.is_leader()) with check (public.is_leader());
-- Only admins delete, and only archived events.
create policy "admins delete archived events" on public.events for delete to authenticated
  using (public.is_admin() and public.event_is_archived(events));

create policy "leaders all parts" on public.event_parts for all to authenticated
  using (public.is_leader()) with check (public.is_leader());
create policy "leaders all registrations" on public.registrations for all to authenticated
  using (public.is_leader()) with check (public.is_leader());
create policy "leaders all payments" on public.payments for all to authenticated
  using (public.is_leader()) with check (public.is_leader());

-- adults: leaders see all sign-ups but manage only their own.
create policy "leaders read adult signups" on public.adult_signups for select to authenticated using (public.is_leader());
create policy "own adult signup insert" on public.adult_signups for insert to authenticated
  with check (public.is_leader() and account_id = auth.uid());
create policy "own adult signup delete" on public.adult_signups for delete to authenticated
  using (public.is_leader() and account_id = auth.uid());
create policy "leaders read adult parts" on public.adult_signup_parts for select to authenticated using (public.is_leader());
create policy "own adult parts write" on public.adult_signup_parts for all to authenticated
  using (public.is_leader() and exists (select 1 from public.adult_signups s where s.id = adult_signup_id and s.account_id = auth.uid()))
  with check (public.is_leader() and exists (select 1 from public.adult_signups s where s.id = adult_signup_id and s.account_id = auth.uid()));

create policy "admins read activity" on public.activity_log for select to authenticated using (public.is_admin());
create policy "admins read backups" on public.backup_log for select to authenticated using (public.is_admin());

-- ---------------------------------------------------------------------------
-- Public (no login) functions for the event link
-- ---------------------------------------------------------------------------

create or replace function public.public_event(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  e public.events;
  s public.settings;
  going int;
  leader text;
  state text;
begin
  select * into e from public.events where public_code = p_code;
  if e.id is null or e.status = 'draft' then
    return null;
  end if;
  select * into s from public.settings where id = 1;
  if false then
    return null;
  end if;
  if e.status = 'cancelled' then
    return jsonb_build_object('state', 'cancelled', 'title', e.title, 'troop_name', s.troop_name, 'troop_place', s.troop_place);
  end if;
  if public.event_is_archived(e) then
    return jsonb_build_object('state', 'ended', 'troop_name', s.troop_name, 'troop_place', s.troop_place);
  end if;
  select count(*) into going from public.registrations r where r.event_id = e.id and r.status = 'going';
  select name into leader from public.accounts where id = e.leader_in_charge;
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
    'troop_name', s.troop_name, 'troop_place', s.troop_place);
end $$;

-- Scout picker for an open event: first name + last initial and patrol only.
create or replace function public.public_scouts(p_code text)
returns table (id uuid, display_name text, patrol text)
language sql stable security definer set search_path = public as $$
  select sc.id, sc.first_name || ' ' || left(sc.last_name, 1) || '.', sc.patrol
  from public.scouts sc
  where sc.active
    and exists (select 1 from public.events e
                where e.public_code = p_code and e.status = 'open' and not public.event_is_archived(e))
  order by sc.first_name, sc.last_name
$$;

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

  select count(*) into going from public.registrations where event_id = e.id and status = 'going';
  wanted := coalesce(array_length(p_scout_ids, 1), 0) + (case when typed is null then 0 else 1 end);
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
    end if;
    reg_ids := reg_ids || reg_id;
    names := names || (select first_name || ' ' || left(last_name, 1) || '.' from public.scouts where id = sid);
    reg_id := null;
  end loop;

  if typed is not null then
    insert into public.registrations (event_id, typed_name, parent_name, parent_contact, source)
    values (e.id, typed, nullif(trim(left(p_parent_name, 80)), ''), nullif(trim(left(p_parent_contact, 120)), ''), 'link')
    returning id into reg_id;
    reg_ids := reg_ids || reg_id;
    names := names || typed;
  end if;

  return jsonb_build_object('registration_ids', to_jsonb(reg_ids), 'names', to_jsonb(names),
                            'amount_cents', e.cost_cents * array_length(reg_ids, 1));
end $$;

-- A parent reports how they paid. Works with the registration ids returned at sign-up, or by
-- picking the scout later. Never overwrites a payment a leader already confirmed.
create or replace function public.public_report_payment(
  p_code text, p_registration_ids uuid[], p_scout_ids uuid[], p_method text, p_note text)
returns int
language plpgsql volatile security definer set search_path = public as $$
declare
  e public.events;
  r record;
  n int := 0;
begin
  if p_method not in ('venmo', 'zelle', 'cash', 'check') then
    raise exception 'Choose how you paid.' using errcode = 'P0001';
  end if;
  select * into e from public.events where public_code = p_code;
  if not found or e.status <> 'open' or public.event_is_archived(e) then
    raise exception 'This event is closed.' using errcode = 'P0001';
  end if;
  if e.cost_cents = 0 then
    return 0;
  end if;
  for r in
    select reg.id from public.registrations reg
    where reg.event_id = e.id and reg.status = 'going'
      and (reg.id = any (coalesce(p_registration_ids, '{}')) or reg.scout_id = any (coalesce(p_scout_ids, '{}')))
    limit 6
  loop
    insert into public.payments (registration_id, amount_cents, method, note, status, entered_by, reported_at)
    values (r.id, e.cost_cents, p_method, nullif(trim(left(p_note, 200)), ''), 'reported', 'parent', now())
    on conflict (registration_id) do update
      set method = excluded.method, note = excluded.note, status = 'reported',
          entered_by = 'parent', reported_at = now(), amount_cents = excluded.amount_cents,
          confirmed_by = null, confirmed_at = null
      where public.payments.status <> 'confirmed';
    n := n + 1;
  end loop;
  return n;
end $$;

revoke all on function public.public_event(text) from public;
revoke all on function public.public_scouts(text) from public;
revoke all on function public.public_signup(text, uuid[], text, text, text) from public;
revoke all on function public.public_report_payment(text, uuid[], uuid[], text, text) from public;
grant execute on function public.public_event(text) to anon, authenticated;
grant execute on function public.public_scouts(text) to anon, authenticated;
grant execute on function public.public_signup(text, uuid[], text, text, text) to anon, authenticated;
grant execute on function public.public_report_payment(text, uuid[], uuid[], text, text) to anon, authenticated;

-- Daily job (called by the server with the service key): archive past events, touch the database.
create or replace function public.daily_maintenance() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  archived int;
begin
  update public.events set archived_at = now()
  where archived_at is null and auto_archive and ends_on < public.troop_today();
  get diagnostics archived = row_count;
  insert into public.backup_log (kind, ok, message) values ('keepalive', true, archived || ' event(s) archived');
  return jsonb_build_object('archived', archived);
end $$;
revoke all on function public.daily_maintenance() from public, anon, authenticated;
grant execute on function public.daily_maintenance() to service_role;
