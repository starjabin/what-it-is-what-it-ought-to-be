-- Harness² durable, tenant-scoped evidence ledger.
-- Runs are append-only; no row grants release authority or permits production mutation.

create table if not exists public.ai_harness_runs (
  id uuid primary key,
  organization_id uuid not null references public.organizations(id) on delete cascade,
  contract_id uuid not null references public.contracts(id) on delete cascade,
  actor_user_id uuid not null references auth.users(id),
  harness_version text not null check (harness_version = '1.0'),
  status text not null check (status in ('passed','incomplete')),
  repair_attempts integer not null check (repair_attempts between 0 and 2),
  release_authorized boolean not null default false check (release_authorized = false),
  created_at timestamptz not null default now(),
  unique (id, organization_id)
);

create table if not exists public.ai_harness_agent_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  harness_run_id uuid not null,
  agent_id text not null check (agent_id in ('evidence','contract','gap-risk','quality')),
  state text not null check (state in ('completed','blocked','not-run')),
  evidence_ids jsonb not null default '[]'::jsonb check (jsonb_typeof(evidence_ids) = 'array'),
  created_at timestamptz not null default now(),
  unique (harness_run_id, agent_id),
  foreign key (harness_run_id, organization_id)
    references public.ai_harness_runs(id, organization_id) on delete cascade
);

create table if not exists public.ai_harness_stage_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  harness_run_id uuid not null,
  stage text not null check (stage in ('baseline','probe','evaluate','compare','improve','record')),
  state text not null check (state in ('passed','failed','not-tested')),
  evidence_reference text not null check (length(btrim(evidence_reference)) between 1 and 500),
  created_at timestamptz not null default now(),
  unique (harness_run_id, stage),
  foreign key (harness_run_id, organization_id)
    references public.ai_harness_runs(id, organization_id) on delete cascade
);

create table if not exists public.ai_harness_evidence (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete cascade,
  harness_run_id uuid not null,
  evidence_id uuid not null references public.evidence(id) on delete restrict,
  source_reference text not null check (length(btrim(source_reference)) between 1 and 500),
  source_hash text not null check (source_hash ~ '^[a-fA-F0-9]{64}$'),
  created_at timestamptz not null default now(),
  unique (harness_run_id, evidence_id),
  foreign key (harness_run_id, organization_id)
    references public.ai_harness_runs(id, organization_id) on delete cascade
);

create index if not exists ai_harness_runs_org_created_idx
  on public.ai_harness_runs(organization_id, created_at desc);
create index if not exists ai_harness_agent_runs_org_idx
  on public.ai_harness_agent_runs(organization_id, harness_run_id);
create index if not exists ai_harness_stage_runs_org_idx
  on public.ai_harness_stage_runs(organization_id, harness_run_id);

alter table public.ai_harness_runs enable row level security;
alter table public.ai_harness_agent_runs enable row level security;
alter table public.ai_harness_stage_runs enable row level security;
alter table public.ai_harness_evidence enable row level security;

drop policy if exists ai_harness_runs_read on public.ai_harness_runs;
create policy ai_harness_runs_read on public.ai_harness_runs
  for select to authenticated using (private.can_review_core(organization_id));
drop policy if exists ai_harness_agents_read on public.ai_harness_agent_runs;
create policy ai_harness_agents_read on public.ai_harness_agent_runs
  for select to authenticated using (private.can_review_core(organization_id));
drop policy if exists ai_harness_stages_read on public.ai_harness_stage_runs;
create policy ai_harness_stages_read on public.ai_harness_stage_runs
  for select to authenticated using (private.can_review_core(organization_id));
drop policy if exists ai_harness_evidence_read on public.ai_harness_evidence;
create policy ai_harness_evidence_read on public.ai_harness_evidence
  for select to authenticated using (private.can_review_core(organization_id));

revoke all on public.ai_harness_runs from anon, authenticated;
revoke all on public.ai_harness_agent_runs from anon, authenticated;
revoke all on public.ai_harness_stage_runs from anon, authenticated;
revoke all on public.ai_harness_evidence from anon, authenticated;
grant select, insert on public.ai_harness_runs, public.ai_harness_agent_runs,
  public.ai_harness_stage_runs, public.ai_harness_evidence to authenticated;

drop policy if exists ai_harness_runs_append on public.ai_harness_runs;
create policy ai_harness_runs_append on public.ai_harness_runs
  for insert to authenticated with check (
    actor_user_id = (select auth.uid())
    and (select auth.jwt()->>'aal') = 'aal2'
    and private.can_contribute_core(organization_id)
    and release_authorized = false
  );
drop policy if exists ai_harness_agents_append on public.ai_harness_agent_runs;
create policy ai_harness_agents_append on public.ai_harness_agent_runs
  for insert to authenticated with check (
    (select auth.jwt()->>'aal') = 'aal2' and private.can_contribute_core(organization_id)
  );
drop policy if exists ai_harness_stages_append on public.ai_harness_stage_runs;
create policy ai_harness_stages_append on public.ai_harness_stage_runs
  for insert to authenticated with check (
    (select auth.jwt()->>'aal') = 'aal2' and private.can_contribute_core(organization_id)
  );
drop policy if exists ai_harness_evidence_append on public.ai_harness_evidence;
create policy ai_harness_evidence_append on public.ai_harness_evidence
  for insert to authenticated with check (
    (select auth.jwt()->>'aal') = 'aal2' and private.can_contribute_core(organization_id)
  );

create or replace function public.record_harness_cycle(
  p_organization uuid,
  p_contract uuid,
  p_run_id uuid,
  p_status text,
  p_repair_attempts integer,
  p_agents jsonb,
  p_stages jsonb,
  p_evidence jsonb
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_actor uuid := auth.uid();
  v_agent_count integer;
  v_stage_count integer;
  v_evidence_count integer;
  v_item record;
begin
  if v_actor is null or coalesce(auth.jwt()->>'aal','') <> 'aal2' then
    raise exception 'Verified MFA session required.';
  end if;
  if not private.can_contribute_core(p_organization) then
    raise exception 'Workspace contribution permission required.';
  end if;
  if not exists (
    select 1 from public.contracts c
    where c.id=p_contract and c.organization_id=p_organization
  ) then raise exception 'Contract is outside the selected workspace.'; end if;
  if p_run_id is null or p_status not in ('passed','incomplete')
     or p_repair_attempts not between 0 and 2
     or jsonb_typeof(p_agents) <> 'array'
     or jsonb_typeof(p_stages) <> 'array'
     or jsonb_typeof(p_evidence) <> 'array' then
    raise exception 'Invalid Harness² cycle payload.';
  end if;

  select count(*) into v_agent_count from jsonb_array_elements(p_agents);
  select count(*) into v_stage_count from jsonb_array_elements(p_stages);
  select count(*) into v_evidence_count from jsonb_array_elements(p_evidence);
  if v_agent_count <> 4 or v_stage_count <> 6 or v_evidence_count < 1 then
    raise exception 'Harness² requires four agents, six stages and cited evidence.';
  end if;

  if exists (
    select 1 from jsonb_to_recordset(p_agents) as a(agent_id text,state text,evidence_ids jsonb)
    where a.agent_id not in ('evidence','contract','gap-risk','quality')
       or a.state not in ('completed','blocked','not-run')
       or jsonb_typeof(a.evidence_ids) <> 'array'
       or (a.state='completed' and jsonb_array_length(a.evidence_ids)=0)
  ) then raise exception 'Invalid agent observation.'; end if;
  if (select count(distinct a.agent_id) from jsonb_to_recordset(p_agents) as a(agent_id text,state text,evidence_ids jsonb)) <> 4 then
    raise exception 'Duplicate or missing agent observation.'; end if;

  if exists (
    select 1 from jsonb_to_recordset(p_stages) as s(stage text,state text,reference text)
    where s.stage not in ('baseline','probe','evaluate','compare','improve','record')
       or s.state not in ('passed','failed','not-tested')
       or length(btrim(coalesce(s.reference,''))) not between 1 and 500
  ) then raise exception 'Invalid lifecycle stage evidence.'; end if;
  if (select count(distinct s.stage) from jsonb_to_recordset(p_stages) as s(stage text,state text,reference text)) <> 6 then
    raise exception 'Duplicate or missing lifecycle stage.'; end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_evidence) as x(evidence_id uuid,source_reference text,source_hash text)
    left join public.evidence e
      on e.id=x.evidence_id and e.organization_id=p_organization and e.contract_id=p_contract
    where e.id is null
       or x.source_hash !~ '^[a-fA-F0-9]{64}$'
       or e.content_hash is null
       or lower(e.content_hash) <> lower(x.source_hash)
       or length(btrim(coalesce(x.source_reference,''))) not between 1 and 500
  ) then raise exception 'Evidence must exist in this contract and match its recorded source hash.'; end if;

  if exists (
    select 1
    from jsonb_to_recordset(p_agents) as a(agent_id text,state text,evidence_ids jsonb)
    cross join lateral jsonb_array_elements_text(a.evidence_ids) as ref(evidence_id)
    where not exists (
      select 1 from jsonb_to_recordset(p_evidence) as x(evidence_id uuid,source_reference text,source_hash text)
      where x.evidence_id::text=ref.evidence_id
    )
  ) then raise exception 'Agent cited evidence outside the verified cycle set.'; end if;

  if p_status='passed' and (
    exists (select 1 from jsonb_to_recordset(p_agents) as a(agent_id text,state text,evidence_ids jsonb) where a.state <> 'completed')
    or exists (select 1 from jsonb_to_recordset(p_stages) as s(stage text,state text,reference text) where s.state <> 'passed')
  ) then raise exception 'A passed cycle requires all agents and lifecycle stages to pass.'; end if;

  insert into public.ai_harness_runs(id,organization_id,contract_id,actor_user_id,harness_version,status,repair_attempts)
  values(p_run_id,p_organization,p_contract,v_actor,'1.0',p_status,p_repair_attempts);

  for v_item in select * from jsonb_to_recordset(p_agents) as a(agent_id text,state text,evidence_ids jsonb)
  loop
    insert into public.ai_harness_agent_runs(organization_id,harness_run_id,agent_id,state,evidence_ids)
    values(p_organization,p_run_id,v_item.agent_id,v_item.state,v_item.evidence_ids);
  end loop;

  for v_item in select * from jsonb_to_recordset(p_stages) as s(stage text,state text,reference text)
  loop
    insert into public.ai_harness_stage_runs(organization_id,harness_run_id,stage,state,evidence_reference)
    values(p_organization,p_run_id,v_item.stage,v_item.state,v_item.reference);
  end loop;

  for v_item in select * from jsonb_to_recordset(p_evidence) as x(evidence_id uuid,source_reference text,source_hash text)
  loop
    insert into public.ai_harness_evidence(organization_id,harness_run_id,evidence_id,source_reference,source_hash)
    values(p_organization,p_run_id,v_item.evidence_id,v_item.source_reference,v_item.source_hash);
  end loop;

  return p_run_id;
end
$$;

revoke all on function public.record_harness_cycle(uuid,uuid,uuid,text,integer,jsonb,jsonb,jsonb) from public, anon;
grant execute on function public.record_harness_cycle(uuid,uuid,uuid,text,integer,jsonb,jsonb,jsonb) to authenticated;
