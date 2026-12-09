-- Add covering indexes for the five foreign keys identified by the Supabase
-- performance advisor on 2026-12-09. Additive and safe for the staging schema.
-- Do not remove existing indexes based only on unused-index telemetry: staging
-- has no customer workload yet.

create index if not exists channels_created_by_idx
  on public.channels (created_by);

create index if not exists channels_project_id_idx
  on public.channels (project_id);

create index if not exists document_assignments_created_by_idx
  on public.document_assignments (created_by);

create index if not exists messages_sender_user_id_idx
  on public.messages (sender_user_id);

create index if not exists team_invitations_invited_by_idx
  on public.team_invitations (invited_by);
