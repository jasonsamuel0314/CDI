-- Upcoming trips for the troop's public home page: just the name and start date of each
-- open trip that hasn't ended. Drafts, cancelled and archived trips are left out, and so is
-- any trip with the word "test" in its name (for trying the site out).
create or replace function public.public_upcoming() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('title', t.title, 'starts_on', t.starts_on) order by t.starts_on, t.title), '[]'::jsonb)
  from (
    select e.title, e.starts_on
    from public.events e
    where e.status = 'open' and not public.event_is_archived(e) and e.ends_on >= public.troop_today()
      and e.title !~* '\mtest\M'
    order by e.starts_on, e.title
    limit 12
  ) t
$$;
revoke all on function public.public_upcoming() from public;
grant execute on function public.public_upcoming() to anon, authenticated;
