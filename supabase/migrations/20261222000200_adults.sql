-- Adult leaders from the Scoutbook roster (a directory for leaders; addresses are not stored).
-- Whether each one has a site account is found by matching accounts.member_id.
create table if not exists public.adults (
  id uuid primary key default gen_random_uuid(),
  member_id text not null unique check (member_id ~ '^[0-9]{5,12}$'),
  first_name text not null check (char_length(first_name) between 1 and 60),
  last_name text not null check (char_length(last_name) between 1 and 60),
  positions text check (char_length(positions) <= 200),
  phone text check (char_length(phone) <= 40),
  email text check (char_length(email) <= 200),
  updated_at timestamptz not null default now()
);

alter table public.adults enable row level security;
drop policy if exists "leaders all adults" on public.adults;
create policy "leaders all adults" on public.adults for all to authenticated
  using (public.is_leader()) with check (public.is_leader());
