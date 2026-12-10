-- Persist the four-role review trace with the atomic candidate.
drop function if exists public.finish_controlled_ai(uuid,uuid,text,text,text,jsonb,uuid[],uuid[]);
create function public.finish_controlled_ai(p_job uuid,p_actor uuid,p_provider text,p_model text,p_response_id text,p_proposal jsonb,p_review_trace jsonb,p_evidence uuid[],p_obligations uuid[])
returns uuid language plpgsql security invoker set search_path='' as $$
declare j public.controlled_ai_jobs%rowtype; c public.contracts%rowtype; l public.controlled_ai_limits%rowtype; v_run uuid; v_output uuid; v_gap uuid; v_count integer;
begin
  if p_actor is null then raise exception 'Actor required'; end if;
  select * into strict j from public.controlled_ai_jobs where id=p_job for update;
  if j.actor_id<>p_actor then raise exception 'Unauthorized'; end if;
  if not exists(select 1 from public.organization_members m where m.organization_id=j.organization_id and m.user_id=p_actor
    and m.role::text in ('owner','admin','contract_manager','contributor','reviewer')) then raise exception 'Unauthorized'; end if;
  if j.state='completed' then return j.gap_id; end if;
  if j.state<>'reserved' or j.expires_at<=now() or j.attempts_used<>j.attempts_reserved
    or cardinality(j.provider_history)<>j.attempts_used or not coalesce(p_provider=any(j.provider_history),false)
    or nullif(trim(p_response_id),'') is null then raise exception 'Invalid completion provenance'; end if;
  select * into strict l from public.controlled_ai_limits where organization_id=j.organization_id for update;
  if l.enabled is not true or l.emergency_stop is not false or not (p_provider=any(l.approved_providers)) or not (p_model=any(l.approved_models)) then raise exception 'Provider or model no longer approved'; end if;
  if not exists(select 1 from public.billing_accounts b where b.organization_id=j.organization_id and (b.status='active' or (b.status='trialing' and b.trial_ends_at>now()))) then raise exception 'Subscription inactive'; end if;
  select * into strict c from public.contracts where id=j.contract_id and organization_id=j.organization_id;
  if coalesce(cardinality(p_evidence),0)=0 or cardinality(p_evidence)>100 then raise exception 'Evidence required'; end if;
  select count(*) into v_count from (
    select e.id from public.evidence e
    join public.document_versions v on v.id=e.document_version_id and v.document_id=e.document_id and v.organization_id=e.organization_id
    join public.documents d on d.id=e.document_id and d.organization_id=e.organization_id
    where e.id=any(p_evidence) and e.organization_id=j.organization_id and e.contract_id=c.id and e.project_id=c.project_id
      and v.is_current and v.processing_status='ready' and d.data_classification in ('public','synthetic') and nullif(trim(e.source_locator),'') is not null
    for share of e,v,d
  ) q;
  if v_count<>cardinality(p_evidence) then raise exception 'Invalid, duplicate, superseded or restricted evidence'; end if;
  if coalesce(cardinality(p_obligations),0)=0 or cardinality(p_obligations)>100 then raise exception 'Obligations required'; end if;
  select count(*) into v_count from (
    select o.id from public.obligations o
    join public.document_versions v on v.id=o.document_version_id and v.organization_id=o.organization_id
    join public.documents d on d.id=v.document_id and d.organization_id=v.organization_id
    where o.id=any(p_obligations) and o.organization_id=j.organization_id and o.contract_id=c.id and o.project_id=c.project_id
      and v.is_current and v.processing_status='ready' and d.data_classification in ('public','synthetic')
    for share of o,v,d
  ) q;
  if v_count<>cardinality(p_obligations) then raise exception 'Invalid, duplicate, superseded or restricted obligation'; end if;
  if p_proposal is null or jsonb_typeof(p_proposal)<>'object' or octet_length(p_proposal::text)>48000 or nullif(trim(p_model),'') is null then raise exception 'Invalid result'; end if;
  if exists(select 1 from unnest(array['what_is','what_ought_to_be','why','gap','impact','action','owner','deadline','status','severity','confidence']) as k
    where jsonb_typeof(p_proposal->k) is distinct from 'string' or (k<>'deadline' and nullif(trim(p_proposal->>k),'') is null)) then raise exception 'Required finding field missing'; end if;
  if p_proposal->>'status'<>'Under Review' or p_proposal->>'severity' not in ('Critical','High','Medium','Low','Informational')
    or p_proposal->>'confidence' not in ('High','Medium','Low') then raise exception 'Invalid finding status or classification'; end if;
  if jsonb_typeof(p_proposal->'missing_information') is distinct from 'array' then raise exception 'Missing-information list required'; end if;
  if p_review_trace is null or jsonb_typeof(p_review_trace)<>'object' or octet_length(p_review_trace::text)>24000
    or jsonb_typeof(p_review_trace->'evidence') is distinct from 'object'
    or jsonb_typeof(p_review_trace->'contract') is distinct from 'object'
    or jsonb_typeof(p_review_trace->'gap') is distinct from 'object'
    or jsonb_typeof(p_review_trace->'quality') is distinct from 'object'
    or p_review_trace->'quality'->>'validationPassed'<>'true' then raise exception 'Independent quality trace missing or failed'; end if;
  insert into public.ai_runs(organization_id,project_id,provider,model,task_type,response_id,status,prompt_version,created_by)
    values(j.organization_id,c.project_id,p_provider,p_model,'controlled_gap_review',p_response_id,'completed','controlled-v2',p_actor) returning id into v_run;
  insert into public.ai_outputs(organization_id,ai_run_id,output_type,schema_version,output_json,reviewer_outcome)
    values(j.organization_id,v_run,'gap_candidate','controlled-v2',
      p_proposal||jsonb_build_object('evidence_ids',to_jsonb(p_evidence),'obligation_ids',to_jsonb(p_obligations),'review_trace',p_review_trace),'pending') returning id into v_output;
  insert into public.gaps(organization_id,project_id,contract_id,what_is,what_ought_to_be,why,gap,impact,action,owner_label,deadline,status,severity,confidence,source_kind,ai_run_id,created_by)
    values(j.organization_id,c.project_id,c.id,p_proposal->>'what_is',p_proposal->>'what_ought_to_be',p_proposal->>'why',p_proposal->>'gap',p_proposal->>'impact',p_proposal->>'action',
      nullif(p_proposal->>'owner','Unassigned'),case when p_proposal->>'deadline'='' then null else (p_proposal->>'deadline')::date end,
      'Under Review',(p_proposal->>'severity')::public.gap_severity,(p_proposal->>'confidence'),'ai',v_run,p_actor) returning id into v_gap;
  insert into public.gap_evidence(gap_id,document_id,locator,evidence_kind,evidence_id,note)
    select v_gap,e.document_id,e.source_locator,case when e.evidence_kind='contradictory' then 'contradictory' else 'supporting' end,e.id,'AI-selected reviewed evidence; independent human verification required'
    from public.evidence e where e.id=any(p_evidence)
    on conflict(gap_id,document_id,locator) do nothing;
  insert into public.ai_citations(organization_id,ai_output_id,evidence_id,citation_label)
    select j.organization_id,v_output,e.id,e.source_locator from public.evidence e where e.id=any(p_evidence);
  insert into public.audit_events(organization_id,actor_user_id,object_type,object_id,action,new_value)
    values(j.organization_id,p_actor,'gap',v_gap::text,'controlled_ai_candidate',jsonb_build_object('job_id',j.id,'run_id',v_run,'status','Under Review','quality_passed',true));
  update public.controlled_ai_jobs set state='completed',gap_id=v_gap where id=j.id;
  return v_gap;
end $$;
revoke all on function public.finish_controlled_ai(uuid,uuid,text,text,text,jsonb,jsonb,uuid[],uuid[]) from public,anon,authenticated;
grant execute on function public.finish_controlled_ai(uuid,uuid,text,text,text,jsonb,jsonb,uuid[],uuid[]) to service_role;
