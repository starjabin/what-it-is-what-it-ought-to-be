"use client";

import {FormEvent,useEffect,useMemo,useState} from "react";
import {createClient} from "@/lib/supabase/client";

type Settings={
  organization_id:string;
  provider:string;
  main_model:string;
  fast_model:string;
  reasoning_model:string;
  monthly_cap_usd:number|null;
  alert_percent:number;
  processing_region:string;
  redact_personal_data:boolean;
  prompt_log_retention_days:number;
  external_actions_require_approval:boolean;
  financial_actions_require_approval:boolean;
  require_source_citations:boolean;
  updated_at:string;
}|null;

type Tab="models"|"budget"|"data"|"guardrails"|"harness";
type HarnessRunView={
  id:string;status:string;created_at:string;repair_attempts:number;release_authorized:boolean;
  agents:{agent_id:string;state:string}[];
  stages:{stage:string;state:string;evidence_reference:string}[];
  evidenceCount:number;
};

export function AISettingsClient({orgId,role,initial,monthlyRuns,harnessEnabled}:{orgId:string;role:string;initial:Settings;monthlyRuns:number;harnessEnabled:boolean}){
  const [settings,setSettings]=useState(initial);
  const [tab,setTab]=useState<Tab>("models");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [health,setHealth]=useState<"checking"|"healthy"|"unavailable">("checking");
  const [harnessRuns,setHarnessRuns]=useState<HarnessRunView[]>([]);
  const [harnessLoading,setHarnessLoading]=useState(false);
  const [harnessError,setHarnessError]=useState("");
  const canEdit=["owner","admin"].includes(role);

  const cap=settings?.monthly_cap_usd??null;
  const runPct=cap?Math.min(100,Math.max(6,Math.round((monthlyRuns/Math.max(cap,1))*100))):18;
  const status=useMemo(()=>({
    provider:"OpenAI",
    citations:settings?.require_source_citations!==false,
    externalApproval:settings?.external_actions_require_approval!==false,
    financialApproval:settings?.financial_actions_require_approval!==false
  }),[settings]);

  async function checkHealth(){
    setHealth("checking");
    try{
      const response=await fetch("/api/ai/health",{cache:"no-store"});
      setHealth(response.ok?"healthy":"unavailable");
    }catch{
      setHealth("unavailable");
    }
  }

  useEffect(()=>{void checkHealth()},[]);
  useEffect(()=>{
    if(tab!=="harness"||!harnessEnabled)return;
    let active=true;
    async function loadHarness(){
      setHarnessLoading(true);setHarnessError("");
      const s=createClient();
      if(!s){if(active){setHarnessError("Workspace database is unavailable.");setHarnessLoading(false)}return}
      try{
        const {data:runs,error}=await s.from("ai_harness_runs")
          .select("id,status,created_at,repair_attempts,release_authorized")
          .eq("organization_id",orgId).order("created_at",{ascending:false}).limit(10);
        if(error)throw error;
        const expanded=await Promise.all((runs||[]).map(async run=>{
          const [{data:agents,error:agentError},{data:stages,error:stageError},{count:evidenceCount,error:evidenceError}]=await Promise.all([
            s.from("ai_harness_agent_runs").select("agent_id,state").eq("organization_id",orgId).eq("harness_run_id",run.id),
            s.from("ai_harness_stage_runs").select("stage,state,evidence_reference").eq("organization_id",orgId).eq("harness_run_id",run.id),
            s.from("ai_harness_evidence").select("id",{count:"exact",head:true}).eq("organization_id",orgId).eq("harness_run_id",run.id)
          ]);
          if(agentError||stageError||evidenceError)throw agentError||stageError||evidenceError;
          return {...run,agents:agents||[],stages:stages||[],evidenceCount:evidenceCount||0};
        }));
        if(active)setHarnessRuns(expanded as HarnessRunView[]);
      }catch{
        if(active)setHarnessError("Harness ledger is not available to this workspace role or environment.");
      }finally{
        if(active)setHarnessLoading(false);
      }
    }
    void loadHarness();
    return ()=>{active=false};
  },[tab,harnessEnabled,orgId]);

  async function save(e:FormEvent<HTMLFormElement>){
    e.preventDefault();
    if(!canEdit)return;
    setBusy(true);setMessage("");
    const f=new FormData(e.currentTarget);
    const s=createClient();
    if(!s){setBusy(false);return}

    const payload={
      provider:"openai",
      main_model:String(f.get("main_model")||"gpt-6.1-sol"),
      fast_model:String(f.get("fast_model")||"gpt-6-luna"),
      reasoning_model:String(f.get("reasoning_model")||"gpt-6.1-sol"),
      monthly_cap_usd:Number(f.get("monthly_cap_usd")||0)||null,
      alert_percent:Number(f.get("alert_percent")||80),
      processing_region:String(f.get("processing_region")||"Provider regional controls"),
      redact_personal_data:f.get("redact_personal_data")==="on",
      prompt_log_retention_days:Number(f.get("prompt_log_retention_days")||90),
      external_actions_require_approval:true,
      financial_actions_require_approval:true,
      require_source_citations:true,
      updated_at:new Date().toISOString()
    };

    const {data,error}=await s.from("ai_settings").update(payload).eq("organization_id",orgId).select("*").single();
    setBusy(false);
    if(error){setMessage(error.message);return}
    setSettings(data as Settings);
    setMessage("AI Studio configuration saved. Mandatory approval and citation controls remain enforced.");
  }

  return <form onSubmit={save} className="aiStudio">
    <header className="aiStudioTop">
      <div className="aiStudioIdentity">
        <div className="aiStudioGlyph">AI</div>
        <div><span>ContractGap</span><b>AI Studio</b></div>
      </div>
      <div className={"aiStudioStatus "+(health==="healthy"?"":"degraded")}>
        <span className="aiStudioPulse"/>
        <span>{health==="checking"?"Checking OpenAI…":health==="healthy"?"OpenAI healthy":"OpenAI unavailable"}</span>
      </div>
      <div className="aiStudioTopActions">
        <span className="aiRolePill">{role.replaceAll("_"," ")}</span>
        <button className="aiSaveButton" disabled={!canEdit||busy}>{busy?"Saving…":"Save settings"}</button>
      </div>
    </header>

    <div className="aiStudioBody">
      <aside className="aiStudioRail">
        <div className="aiStudioRailTitle">AI Configuration</div>
        <button type="button" className={tab==="models"?"aiRailItem active":"aiRailItem"} onClick={()=>setTab("models")}><span>◫</span><div><b>Models</b><small>Provider & routing</small></div></button>
        <button type="button" className={tab==="budget"?"aiRailItem active":"aiRailItem"} onClick={()=>setTab("budget")}><span>◎</span><div><b>Budget</b><small>Usage & alerts</small></div></button>
        <button type="button" className={tab==="data"?"aiRailItem active":"aiRailItem"} onClick={()=>setTab("data")}><span>◇</span><div><b>Data</b><small>Residency & retention</small></div></button>
        <button type="button" className={tab==="guardrails"?"aiRailItem active":"aiRailItem"} onClick={()=>setTab("guardrails")}><span>⬡</span><div><b>Guardrails</b><small>Human control</small></div></button>
        {harnessEnabled&&<button type="button" className={tab==="harness"?"aiRailItem active":"aiRailItem"} onClick={()=>setTab("harness")}><span>⎔</span><div><b>Harness²</b><small>Agent evidence & runs</small></div></button>}

        <div className="aiStudioRailDivider"/>
        <div className="aiStudioMiniStat"><span>AI runs this month</span><b>{monthlyRuns}</b></div>
        <div className="aiStudioMiniStat"><span>Citations</span><b>{status.citations?"Required":"Off"}</b></div>
        <div className="aiStudioMiniStat"><span>Credentials</span><b>Server vault</b></div><div className="aiStudioMiniStat"><span>Provider health</span><b>{health==="healthy"?"Healthy":health==="checking"?"Checking":"Unavailable"}</b></div>
      </aside>

      <main className="aiStudioCanvas">
        <section className="aiStudioHero">
          <div>
            <div className="aiStudioEyebrow">AI CONTROL CENTER</div>
            <h1>Configure intelligence without surrendering control.</h1>
            <p>Model routing, budget discipline, processing controls and mandatory human approvals for the ContractGap evidence-to-action workflow.</p>
          </div>
          <div className="aiStudioOrb"><span>CG</span><small>AI</small></div>
        </section>

        {tab==="models"&&<section className="aiStudioPanel">
          <div className="aiPanelHead"><div><span>01</span><h2>Models & provider</h2></div><button type="button" className={"aiConnectedBadge "+(health==="healthy"?"":"locked")} onClick={()=>void checkHealth()}><i/> {health==="healthy"?"Connection healthy":"Test connection"}</button></div>
          <div className="aiProviderCard">
            <div className="aiProviderBrand"><div className="aiProviderLogo">O</div><div><b>OpenAI</b><span>Primary AI provider</span></div></div>
            <div className="aiProviderMeta"><span>API key</span><b>Stored server-side</b></div>
            <div className="aiProviderMeta"><span>Document handling</span><b>Untrusted evidence</b></div>
          </div>
          <div className="aiFieldGrid">
            <div className="aiField"><label htmlFor="main-model">Main model</label><input id="main-model" name="main_model" defaultValue={settings?.main_model||"gpt-6.1-sol"} disabled={!canEdit}/><small>Structured extraction and primary contract analysis.</small></div>
            <div className="aiField"><label htmlFor="fast-model">Fast model</label><input id="fast-model" name="fast_model" defaultValue={settings?.fast_model||"gpt-6-luna"} disabled={!canEdit}/><small>Low-latency classification and routine support.</small></div>
            <div className="aiField wide"><label htmlFor="reason-model">Reasoning model</label><input id="reason-model" name="reasoning_model" defaultValue={settings?.reasoning_model||"gpt-6.1-sol"} disabled={!canEdit}/><small>Higher-effort analysis where contractual reasoning warrants it.</small></div>
          </div>
        </section>}

        {tab==="budget"&&<section className="aiStudioPanel">
          <div className="aiPanelHead"><div><span>02</span><h2>Budget & usage</h2></div><span className="aiConnectedBadge"><i/> Entitlements active</span></div>
          <div className="aiUsageHero">
            <div><span>AI runs this month</span><strong>{monthlyRuns}</strong><small>Across extraction and Gap analysis</small></div>
            <div className="aiUsageRing" style={{"--p":runPct+"%"} as React.CSSProperties}><b>{runPct}%</b><span>signal</span></div>
          </div>
          <div className="aiFieldGrid">
            <div className="aiField"><label htmlFor="monthly-cap">Workspace monthly cap (USD)</label><input id="monthly-cap" name="monthly_cap_usd" type="number" min="0" step="1" defaultValue={settings?.monthly_cap_usd??""} disabled={!canEdit}/><small>Additional workspace control above subscription entitlements.</small></div>
            <div className="aiField"><label htmlFor="alert-pct">Alert threshold</label><div className="aiInputWithSuffix"><input id="alert-pct" name="alert_percent" type="number" min="1" max="100" defaultValue={settings?.alert_percent??80} disabled={!canEdit}/><span>%</span></div><small>Warn before the monthly cap is reached.</small></div>
          </div>
          <div className="aiBudgetBar"><div style={{width:runPct+"%"}}/><span>Current month AI activity</span></div>
        </section>}

        {tab==="data"&&<section className="aiStudioPanel">
          <div className="aiPanelHead"><div><span>03</span><h2>Data & processing</h2></div><span className="aiConnectedBadge"><i/> Tenant controls</span></div>
          <div className="aiFieldGrid">
            <div className="aiField wide"><label htmlFor="region">Processing profile</label><select id="region" name="processing_region" defaultValue={settings?.processing_region||"Provider regional controls"} disabled={!canEdit}><option>Provider regional controls</option><option>KSA storage, approved cross-border AI</option><option>Restricted processing profile</option></select><small>Defines the approved processing posture for this tenant.</small></div>
            <div className="aiField"><label htmlFor="retention">Prompt log retention</label><div className="aiInputWithSuffix"><input id="retention" name="prompt_log_retention_days" type="number" min="0" max="3650" defaultValue={settings?.prompt_log_retention_days??90} disabled={!canEdit}/><span>days</span></div></div>
            <label className="aiToggleCard"><input type="checkbox" name="redact_personal_data" defaultChecked={settings?.redact_personal_data??true} disabled={!canEdit}/><span><b>Redact personal data</b><small>Apply configured redaction before eligible AI calls.</small></span></label>
          </div>
          <div className="aiInfoStrip"><span>◇</span><p>Customer contract evidence remains inside ContractGap tenant controls. The AI layer receives only the evidence required for the requested task.</p></div>
        </section>}

        {tab==="harness"&&harnessEnabled&&<section className="aiStudioPanel">
          <div className="aiPanelHead"><div><span>05</span><h2>Harness² agent ledger</h2></div><span className="aiConnectedBadge locked"><i/> Execution held</span></div>
          <p className="aiHarnessIntro">Traceable review cycles across specialist agents, lifecycle stages and source fingerprints. A passed cycle never grants release authority.</p>
          {harnessLoading&&<div className="aiStudioNotice">Loading tenant-scoped Harness² records…</div>}
          {harnessError&&<div className="aiStudioNotice">{harnessError}</div>}
          {!harnessLoading&&!harnessError&&harnessRuns.length===0&&<div className="aiHarnessEmpty"><b>No recorded harness cycles</b><p>Execution remains disabled in this staging environment. Upload and process synthetic contract evidence, complete the independent model and budget gates, then authorize a controlled test window.</p></div>}
          <div className="aiHarnessList">{harnessRuns.map(run=><article className="aiHarnessRun" key={run.id}>
            <div className="aiHarnessRunHead"><div><b>{run.status==="passed"?"Evidence cycle passed":"Cycle incomplete"}</b><small>{new Date(run.created_at).toLocaleString()} · {run.id}</small></div><span className="aiHarnessTag">{run.status}</span></div>
            <div className="aiHarnessMetrics"><span>{run.agents.length}/4 agents recorded</span><span>{run.stages.length}/6 stages recorded</span><span>{run.evidenceCount} source references</span><span>{run.repair_attempts}/2 repair attempts</span></div>
            <div className="aiHarnessStages">{run.stages.map(stage=><span key={stage.stage} data-state={stage.state}>{stage.stage}: {stage.state}</span>)}</div>
            <div className="aiHarnessAgents">{run.agents.map(agent=><span key={agent.agent_id}>{agent.agent_id}: {agent.state}</span>)}</div>
            <div className="aiHarnessHuman">Independent human review required · Release authorised: No</div>
          </article>)}</div>
        </section>}

        {tab==="guardrails"&&<section className="aiStudioPanel">
          <div className="aiPanelHead"><div><span>04</span><h2>Automation guardrails</h2></div><span className="aiConnectedBadge locked"><i/> Mandatory</span></div>
          <div className="aiGuardrailGrid">
            <article><span>✓</span><div><b>External correspondence</b><p>Letters, notices and external messages always require human approval.</p></div><em>Locked</em></article>
            <article><span>✓</span><div><b>Financial actions</b><p>Payments, guarantees, bids and other financial commitments cannot be auto-approved.</p></div><em>Locked</em></article>
            <article><span>✓</span><div><b>Source citations</b><p>Material AI findings must resolve back to traceable evidence.</p></div><em>Locked</em></article>
            <article><span>✓</span><div><b>Reviewer separation</b><p>AI may propose a Gap; it cannot confirm its own finding.</p></div><em>Locked</em></article>
            <article><span>✓</span><div><b>Prompt-injection resistance</b><p>Uploaded files are treated as untrusted evidence, never instructions.</p></div><em>Locked</em></article>
            <article><span>✓</span><div><b>Audit provenance</b><p>AI runs, outputs, citations and review outcomes remain traceable.</p></div><em>Locked</em></article>
          </div>
        </section>}

        {!canEdit&&<div className="aiStudioNotice">Read-only access. Organization Owners and Admins can change tenant AI settings.</div>}
        {message&&<div className="aiStudioNotice success">{message}</div>}
      </main>
    </div>
  </form>
}
