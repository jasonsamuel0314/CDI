-- Scoutmaster conferences and Boards of Review.
-- A scout who is ready for a rank goes through three stages:
--   conference (needs a Scoutmaster conference) -> board (needs a Board of Review) -> done.
-- Finished ones are deleted 60 days after the board (Scoutbook is the official record).

create table public.advancements (
  id uuid primary key default gen_random_uuid(),
  scout_id uuid not null references public.scouts (id) on delete cascade,
  rank text not null check (rank in ('Scout', 'Tenderfoot', 'Second Class', 'First Class', 'Star', 'Life', 'Eagle')),
  stage text not null default 'conference' check (stage in ('conference', 'board', 'done')),
  ready_on date not null default public.troop_today(),
  conference_planned_on date,
  conference_plan_note text check (char_length(conference_plan_note) <= 120),
  conference_on date,
  conference_by uuid references public.accounts (id) on delete set null,
  board_planned_on date,
  board_plan_note text check (char_length(board_plan_note) <= 120),
  board_on date,
  board_by uuid references public.accounts (id) on delete set null,
  created_by uuid references public.accounts (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (scout_id, rank),
  -- The dates always match the stage, so a scout can't skip the conference.
  check (
    (stage = 'conference' and conference_on is null and board_on is null)
    or (stage = 'board' and conference_on is not null and board_on is null)
    or (stage = 'done' and conference_on is not null and board_on is not null and board_on >= conference_on)
  )
);

create index on public.advancements (stage);

-- Who added a scout and who marked each step is recorded by the database, not sent by the page.
create or replace function public.stamp_advancement() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.created_by := auth.uid();
    new.conference_by := case when new.conference_on is null then null else auth.uid() end;
    new.board_by := case when new.board_on is null then null else auth.uid() end;
  else
    -- Names can only be cleared (as when a leader's account is removed), never changed by hand.
    if new.created_by is not null then new.created_by := old.created_by; end if;
    if new.conference_on is distinct from old.conference_on then
      new.conference_by := case when new.conference_on is null then null else auth.uid() end;
    elsif new.conference_by is not null then
      new.conference_by := old.conference_by;
    end if;
    if new.board_on is distinct from old.board_on then
      new.board_by := case when new.board_on is null then null else auth.uid() end;
    elsif new.board_by is not null then
      new.board_by := old.board_by;
    end if;
    new.updated_at := now();
  end if;
  return new;
end $$;

create trigger stamp_advancement before insert or update on public.advancements
  for each row execute function public.stamp_advancement();

create trigger log_advancements after insert or update or delete on public.advancements
  for each row execute function public.log_change();

alter table public.advancements enable row level security;
create policy "leaders all advancements" on public.advancements for all to authenticated
  using (public.is_leader()) with check (public.is_leader());

revoke all on public.advancements from anon;
grant select, insert, update, delete on public.advancements to authenticated;

-- The daily job also deletes finished conference/board records 60 days after the board.
create or replace function public.daily_maintenance() returns jsonb
language plpgsql volatile security definer set search_path = public as $$
declare
  archived int;
  cleared int;
  boards int;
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

  insert into public.backup_log (kind, ok, message)
  values ('keepalive', true, archived || ' event(s) archived, ' || cleared || ' parent contact(s) cleared, '
    || boards || ' old board record(s) removed');
  return jsonb_build_object('archived', archived, 'contacts_cleared', cleared, 'boards_removed', boards);
end $$;
revoke all on function public.daily_maintenance() from public, anon, authenticated;
grant execute on function public.daily_maintenance() to service_role;
