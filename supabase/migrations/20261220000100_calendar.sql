-- Family calendar: a secret subscription feed of troop events, plus a lookup of that
-- secret from an event link (families who have an event link may subscribe).

create or replace function public.public_calendar_token(p_code text) returns text
language sql stable security definer set search_path = public as $$
  select s.calendar_token
  from public.events e, public.settings s
  where e.public_code = p_code and e.status <> 'draft' and not public.event_is_archived(e)
  limit 1;
$$;

-- Only event names, dates, places and links: no scout names, no money.
create or replace function public.public_calendar(p_token text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  ok boolean;
begin
  select exists (select 1 from public.settings where calendar_token = p_token and length(p_token) >= 16) into ok;
  if not ok then
    return null;
  end if;
  return jsonb_build_object(
    'troop_name', (select troop_name from public.settings limit 1),
    'events', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', e.id,
        'code', e.public_code,
        'title', e.title,
        'location', e.location,
        'meet_details', e.meet_details,
        'starts_on', e.starts_on,
        'ends_on', e.ends_on,
        'cancelled', e.status = 'cancelled',
        'ended', public.event_is_archived(e)
      ) order by e.starts_on)
      from public.events e
      where e.status <> 'draft' and e.ends_on >= public.troop_today() - 90
    ), '[]'::jsonb)
  );
end $$;

revoke all on function public.public_calendar_token(text) from public;
revoke all on function public.public_calendar(text) from public;
grant execute on function public.public_calendar_token(text) to anon, authenticated;
grant execute on function public.public_calendar(text) to anon, authenticated;
