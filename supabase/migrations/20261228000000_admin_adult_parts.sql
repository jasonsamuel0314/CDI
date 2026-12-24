-- Summer camp, part 3: admins can set other leaders' days and nights (or trip parts),
-- e.g. for a leader who isn't comfortable with the site. Leaders still manage only their own.

create policy "admins all adult signups" on public.adult_signups for all to authenticated
  using (public.is_admin())
  with check (public.is_admin() and exists (
    select 1 from public.accounts a where a.id = account_id and a.status = 'active'));

-- A part must belong to the same event as the sign-up.
create policy "admins all adult parts" on public.adult_signup_parts for all to authenticated
  using (public.is_admin())
  with check (public.is_admin() and exists (
    select 1 from public.adult_signups s join public.event_parts p on p.event_id = s.event_id
    where s.id = adult_signup_id and p.id = event_part_id));
