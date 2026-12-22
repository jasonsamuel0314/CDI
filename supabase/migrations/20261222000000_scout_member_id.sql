-- Scouting America member ID, so a Scoutbook roster can be imported again without duplicates
-- (and two scouts with the same name stay separate).
alter table public.scouts
  add column if not exists member_id text check (member_id ~ '^[0-9]{5,12}$');

create unique index if not exists scouts_member_id_key on public.scouts (member_id) where member_id is not null;
