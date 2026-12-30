-- Troop fees: one fee per season (Sept–June) that every active scout owes.
-- A scout with no fee_scouts row owes the season's amount and hasn't paid.

create table public.fee_seasons (
  id uuid primary key default gen_random_uuid(),
  public_code text not null unique default public.random_code(10),
  name text not null check (char_length(name) between 1 and 80),
  amount_cents int not null check (amount_cents between 1 and 100000),
  starts_on date not null,
  ends_on date not null,
  due_on date not null,
  status text not null default 'open' check (status in ('open', 'closed')),
  created_by uuid references public.accounts (id) on delete set null,
  created_at timestamptz not null default now(),
  check (ends_on >= starts_on)
);
-- Only one season collects at a time.
create unique index fee_seasons_one_open on public.fee_seasons ((true)) where status = 'open';

create table public.fee_scouts (
  season_id uuid not null references public.fee_seasons (id) on delete cascade,
  scout_id uuid not null references public.scouts (id) on delete cascade,
  amount_cents int check (amount_cents is null or amount_cents between 0 and 100000), -- null: the season's amount
  waived boolean not null default false,
  waive_note text check (waive_note is null or char_length(waive_note) <= 200),       -- leaders only
  method text check (method in ('venmo', 'zelle', 'cash', 'check')),
  note text check (note is null or char_length(note) <= 200),
  pay_status text check (pay_status in ('reported', 'confirmed', 'not_received')),
  paid_cents int check (paid_cents is null or paid_cents between 0 and 100000),       -- the amount reported or recorded
  entered_by text check (entered_by in ('parent', 'leader')),
  reported_at timestamptz,
  confirmed_by uuid references public.accounts (id) on delete set null,
  confirmed_at timestamptz,
  primary key (season_id, scout_id),
  check ((pay_status is null) = (method is null))
);
create index fee_scouts_reported on public.fee_scouts (pay_status) where pay_status = 'reported';

alter table public.fee_seasons enable row level security;
alter table public.fee_scouts enable row level security;
revoke all on public.fee_seasons, public.fee_scouts from anon;
create policy "leaders read fee seasons" on public.fee_seasons for select to authenticated using (public.is_leader());
create policy "leaders add fee seasons" on public.fee_seasons for insert to authenticated with check (public.is_leader());
create policy "leaders change fee seasons" on public.fee_seasons for update to authenticated
  using (public.is_leader()) with check (public.is_leader());
create policy "leaders read fee scouts" on public.fee_scouts for select to authenticated using (public.is_leader());
create policy "leaders add fee scouts" on public.fee_scouts for insert to authenticated with check (public.is_leader());
create policy "leaders change fee scouts" on public.fee_scouts for update to authenticated
  using (public.is_leader()) with check (public.is_leader());
create policy "leaders clear fee scouts" on public.fee_scouts for delete to authenticated using (public.is_leader());

create trigger log_fee_seasons after insert or update or delete on public.fee_seasons
  for each row execute function public.log_change();
create trigger log_fee_scouts after insert or update or delete on public.fee_scouts
  for each row execute function public.log_change();

-- Like trip payments: a parent can re-report the same scout once every 2 minutes, and a season
-- takes at most 60 parent reports an hour, or twice the roster when that's more (the whole troop
-- can pay in the first hour). Leaders are never limited.
create or replace function public.limit_fee_reports() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.entered_by is distinct from 'parent' or new.reported_at is not distinct from (case when tg_op = 'UPDATE' then old.reported_at end) then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.entered_by = 'parent' and old.reported_at > now() - interval '2 minutes' then
    raise exception 'You just reported this payment. Please wait a couple of minutes before changing it.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.fee_scouts
      where season_id = new.season_id and entered_by = 'parent' and reported_at > now() - interval '1 hour')
     >= greatest(60, 2 * (select count(*) from public.scouts where active)) then
    raise exception 'Too many payment reports right now. Please try again in a little while.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger limit_fee_reports before insert or update on public.fee_scouts
  for each row execute function public.limit_fee_reports();
revoke all on function public.limit_fee_reports() from public, anon, authenticated;

-- Keep the amount that was actually reported or recorded, so a later change to the season's fee
-- doesn't change past payments. And a fee with a payment on it can't be waived or set to $0:
-- remove the payment first, so money received is never hidden.
create or replace function public.stamp_fee_payment() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.pay_status is null then
    new.paid_cents := null;
  elsif tg_op = 'INSERT' or old.pay_status is null or new.reported_at is distinct from old.reported_at or new.paid_cents is null then
    new.paid_cents := coalesce(new.amount_cents, (select amount_cents from public.fee_seasons where id = new.season_id));
  end if;
  if new.pay_status is not null and (new.waived or new.amount_cents = 0) then
    raise exception 'Remove the payment before waiving this fee.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger stamp_fee_payment before insert or update on public.fee_scouts
  for each row execute function public.stamp_fee_payment();
revoke all on function public.stamp_fee_payment() from public, anon, authenticated;

-- What a parent sees for one scout: done, reported, due or overdue. A waived fee and a paid one
-- both read "done", so the fee link can't be used to find out which families had a waiver.
create or replace function public.fee_state(s public.fee_seasons, f public.fee_scouts) returns text
language sql stable set search_path = public as $$
  select case
    when f.waived or coalesce(f.amount_cents, s.amount_cents) = 0 or f.pay_status = 'confirmed' then 'done'
    when f.pay_status = 'reported' then 'reported'
    when public.troop_today() > s.due_on then 'overdue'
    else 'due'
  end
$$;
revoke all on function public.fee_state(public.fee_seasons, public.fee_scouts) from public, anon;
grant execute on function public.fee_state(public.fee_seasons, public.fee_scouts) to authenticated;

-- The fee link page: the season and the troop list (names only; statuses come one scout at a time).
create or replace function public.public_fee(p_code text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  s public.fee_seasons;
  st public.settings;
begin
  select * into s from public.fee_seasons where public_code = p_code;
  if not found then
    return null;
  end if;
  select * into st from public.settings where id = 1;
  return jsonb_build_object(
    'state', s.status,
    'name', s.name,
    'amount_cents', s.amount_cents,
    'due_on', s.due_on,
    'venmo_username', st.venmo_username,
    'zelle_contact', st.zelle_contact,
    'troop_name', st.troop_name,
    'troop_place', st.troop_place,
    'scouts', case when s.status = 'open' then coalesce((
      select jsonb_agg(jsonb_build_object('id', sc.id, 'display_name', sc.first_name || ' ' || left(sc.last_name, 1) || '.', 'patrol', sc.patrol)
                       order by sc.first_name, sc.last_name)
      from public.scouts sc where sc.active), '[]'::jsonb) else '[]'::jsonb end
  );
end $$;

-- Status for the scouts a parent picked (at most 6 at a time).
create or replace function public.public_fee_status(p_code text, p_scout_ids uuid[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  s public.fee_seasons;
begin
  select * into s from public.fee_seasons where public_code = p_code and status = 'open';
  if not found then
    return '[]'::jsonb;
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', sc.id,
      'state', public.fee_state(s, f),
      'amount_cents', case when public.fee_state(s, f) = 'done' then 0 else coalesce(f.amount_cents, s.amount_cents) end))
    from (select * from public.scouts where active and id = any (coalesce(p_scout_ids, '{}')) limit 6) sc
    left join public.fee_scouts f on f.season_id = s.id and f.scout_id = sc.id
  ), '[]'::jsonb);
end $$;

-- A parent reports one payment for one or more scouts. Paid, waived and already-reported scouts
-- are skipped, so one sibling reported a minute ago doesn't block the rest.
create or replace function public.public_fee_report(p_code text, p_scout_ids uuid[], p_method text, p_note text)
returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  s public.fee_seasons;
  r record;
  n int := 0;
  total int := 0;
begin
  if p_method not in ('venmo', 'zelle', 'cash', 'check') then
    raise exception 'Choose how you paid.' using errcode = 'P0001';
  end if;
  select * into s from public.fee_seasons where public_code = p_code;
  if not found or s.status <> 'open' then
    raise exception 'This troop fee is closed. Message the leaders through Scoutbook.' using errcode = 'P0001';
  end if;
  for r in
    select sc.id, coalesce(f.amount_cents, s.amount_cents) as amount
    from (select * from public.scouts where active and id = any (coalesce(p_scout_ids, '{}')) limit 6) sc
    left join public.fee_scouts f on f.season_id = s.id and f.scout_id = sc.id
    where not coalesce(f.waived, false)
      and coalesce(f.amount_cents, s.amount_cents) > 0
      and f.pay_status is distinct from 'confirmed'
      and f.pay_status is distinct from 'reported'
  loop
    insert into public.fee_scouts (season_id, scout_id, method, note, pay_status, entered_by, reported_at)
    values (s.id, r.id, p_method, nullif(trim(left(p_note, 200)), ''), 'reported', 'parent', now())
    on conflict (season_id, scout_id) do update
      set method = excluded.method, note = excluded.note, pay_status = 'reported', entered_by = 'parent',
          reported_at = now(), confirmed_by = null, confirmed_at = null
      where public.fee_scouts.pay_status is distinct from 'confirmed' and public.fee_scouts.pay_status is distinct from 'reported'
        and not public.fee_scouts.waived;
    n := n + 1;
    total := total + r.amount;
  end loop;
  return jsonb_build_object('count', n, 'amount_cents', total);
end $$;

revoke all on function public.public_fee(text) from public;
revoke all on function public.public_fee_status(text, uuid[]) from public;
revoke all on function public.public_fee_report(text, uuid[], text, text) from public;
grant execute on function public.public_fee(text) to anon, authenticated;
grant execute on function public.public_fee_status(text, uuid[]) to anon, authenticated;
grant execute on function public.public_fee_report(text, uuid[], text, text) to anon, authenticated;
