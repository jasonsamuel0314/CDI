-- Summer camp, part 3: admins can set other leaders' days and nights (or trip parts),
-- e.g. for a leader who isn't comfortable with the site. Leaders still manage only their own.

-- Admins add a sign-up for any active leader, and can take anyone off.
-- (No update: a sign-up never moves to another event.)
create policy "admins add adult signups" on public.adult_signups for insert to authenticated
  with check (public.is_admin() and exists (
    select 1 from public.accounts a where a.id = account_id and a.status = 'active'));
create policy "admins delete adult signups" on public.adult_signups for delete to authenticated
  using (public.is_admin());

create policy "admins all adult parts" on public.adult_signup_parts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- For everyone (leaders and admins): a part must belong to the same event as the sign-up.
create policy "adult parts match the event" on public.adult_signup_parts as restrictive for insert to authenticated
  with check (exists (
    select 1 from public.adult_signups s join public.event_parts p on p.event_id = s.event_id
    where s.id = adult_signup_id and p.id = event_part_id));
create policy "adult parts stay on the event" on public.adult_signup_parts as restrictive for update to authenticated
  using (true)
  with check (exists (
    select 1 from public.adult_signups s join public.event_parts p on p.event_id = s.event_id
    where s.id = adult_signup_id and p.id = event_part_id));
