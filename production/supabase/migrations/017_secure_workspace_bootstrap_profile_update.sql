-- Keep the first-owner email sourced from the verified Supabase JWT in the
-- SECURITY DEFINER organization trigger. The invoker RPC only updates profile
-- columns permitted by the restrictive candidate policy.
create or replace function private.bootstrap_org_owner()
returns trigger
language plpgsql
security definer
set search_path=''
as $$
begin
  if auth.uid() is null or new.created_by <> auth.uid() then
    raise exception 'invalid organization creator';
  end if;
  insert into public.organization_members(organization_id,user_id,role,email)
  values(
    new.id,
    new.created_by,
    'owner',
    coalesce(nullif(lower(trim(auth.jwt()->>'email')),''),'')
  );
  return new;
end
$$;
revoke all on function private.bootstrap_org_owner() from public;

create or replace function public.bootstrap_workspace_v3(
  p_display_name text,
  p_job_title text,
  p_organization_name text,
  p_market text,
  p_currency text,
  p_project_name text,
  p_project_code text,
  p_contract_title text,
  p_contract_number text
)
returns jsonb
language plpgsql
security invoker
set search_path=''
as $$
declare
  v_user_id uuid := auth.uid();
  v_existing_org uuid;
  v_existing_project uuid;
  v_existing_contract uuid;
  v_org_id uuid := gen_random_uuid();
  v_project_id uuid := gen_random_uuid();
  v_contract_id uuid := gen_random_uuid();
  v_channel_id uuid := gen_random_uuid();
begin
  if v_user_id is null then raise exception 'authentication required' using errcode='42501'; end if;
  if length(trim(coalesce(p_display_name,'')))<2 then raise exception 'name is required'; end if;
  if length(trim(coalesce(p_organization_name,'')))<2 then raise exception 'organization name is required'; end if;
  if length(trim(coalesce(p_project_name,'')))<2 then raise exception 'project name is required'; end if;
  if length(trim(coalesce(p_project_code,'')))<1 then raise exception 'project code is required'; end if;
  if length(trim(coalesce(p_contract_title,'')))<2 then raise exception 'contract title is required'; end if;
  if p_currency not in ('USD','SAR','AED','GBP','EUR') then raise exception 'unsupported currency'; end if;

  select m.organization_id into v_existing_org
  from public.organization_members m
  where m.user_id=v_user_id
  order by m.created_at
  limit 1;

  if v_existing_org is not null then
    update public.organization_members
    set display_name=trim(p_display_name),
        job_title=nullif(trim(coalesce(p_job_title,'')),'')
    where organization_id=v_existing_org and user_id=v_user_id;

    select p.id into v_existing_project
    from public.projects p where p.organization_id=v_existing_org
    order by p.created_at limit 1;

    if v_existing_project is null then
      insert into public.projects(id,organization_id,code,name,market,status,created_by)
      values(v_project_id,v_existing_org,trim(p_project_code),trim(p_project_name),
        coalesce(nullif(trim(p_market),''),'Global / International'),'Execution',v_user_id);
      v_existing_project:=v_project_id;
    end if;

    select c.id into v_existing_contract
    from public.contracts c where c.project_id=v_existing_project
    order by c.created_at limit 1;

    if v_existing_contract is null then
      insert into public.contracts(id,organization_id,project_id,contract_number,title,currency,status,created_by)
      values(v_contract_id,v_existing_org,v_existing_project,
        nullif(trim(coalesce(p_contract_number,'')),''),trim(p_contract_title),p_currency,'Active',v_user_id);
      v_existing_contract:=v_contract_id;
    end if;

    insert into public.ai_settings(organization_id,updated_by)
    values(v_existing_org,v_user_id) on conflict(organization_id) do nothing;

    return jsonb_build_object('organization_id',v_existing_org,'project_id',v_existing_project,
      'contract_id',v_existing_contract,'already_exists',true);
  end if;

  insert into public.organizations(id,name,market,currency,created_by)
  values(v_org_id,trim(p_organization_name),
    coalesce(nullif(trim(p_market),''),'Global / International'),p_currency,v_user_id);

  update public.organization_members
  set display_name=trim(p_display_name),
      job_title=nullif(trim(coalesce(p_job_title,'')),'')
  where organization_id=v_org_id and user_id=v_user_id;

  insert into public.projects(id,organization_id,code,name,market,status,created_by)
  values(v_project_id,v_org_id,trim(p_project_code),trim(p_project_name),
    coalesce(nullif(trim(p_market),''),'Global / International'),'Execution',v_user_id);

  insert into public.contracts(id,organization_id,project_id,contract_number,title,currency,status,created_by)
  values(v_contract_id,v_org_id,v_project_id,nullif(trim(coalesce(p_contract_number,'')),''),trim(p_contract_title),p_currency,'Active',v_user_id);

  insert into public.channels(id,organization_id,project_id,name,description,created_by)
  values(v_channel_id,v_org_id,null,'General','Organization-wide commercial and contract coordination.',v_user_id);

  insert into public.ai_settings(organization_id,updated_by)
  values(v_org_id,v_user_id) on conflict(organization_id) do nothing;

  return jsonb_build_object('organization_id',v_org_id,'project_id',v_project_id,
    'contract_id',v_contract_id,'channel_id',v_channel_id,'already_exists',false);
end
$$;

revoke all on function public.bootstrap_workspace_v3(text,text,text,text,text,text,text,text,text) from public;
revoke all on function public.bootstrap_workspace_v3(text,text,text,text,text,text,text,text,text) from anon;
grant execute on function public.bootstrap_workspace_v3(text,text,text,text,text,text,text,text,text) to authenticated;
