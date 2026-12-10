-- Explicit deny policies document that transaction tables are never directly user-readable/writable.
drop policy if exists controlled_ai_limits_deny_client on public.controlled_ai_limits;
create policy controlled_ai_limits_deny_client on public.controlled_ai_limits
  for all to anon,authenticated using (false) with check (false);
drop policy if exists controlled_ai_jobs_deny_client on public.controlled_ai_jobs;
create policy controlled_ai_jobs_deny_client on public.controlled_ai_jobs
  for all to anon,authenticated using (false) with check (false);
drop policy if exists controlled_ai_security_events_deny_client on public.controlled_ai_security_events;
create policy controlled_ai_security_events_deny_client on public.controlled_ai_security_events
  for all to anon,authenticated using (false) with check (false);
