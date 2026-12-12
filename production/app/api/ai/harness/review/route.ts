import {cookies} from "next/headers";
import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {verifiedMfaSubject,chooseWorkspace,WORKSPACE_COOKIE} from "@/lib/security/session-scope";
import {readStringFields} from "@/lib/security/api-input";
import {RequestContractError} from "@/lib/security/request-contract";
import {verifyEvidenceBlob} from "@/lib/security/evidence-integrity";
import {createAuditSink} from "@/lib/security/audit-rpc";
import {controlledReview} from "@/lib/security/controlled-review";
import {createOpenAIReviewRunner} from "@/lib/ai/openai-review-runner";
import {requireConfiguredModel} from "@/lib/security/trusted-registry";

export const runtime="nodejs";
export const maxDuration=120;

const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export async function POST(request:Request){
  if(process.env.GAP_AI_ENVIRONMENT!=="staging"||process.env.VERCEL_ENV!=="preview"||
     process.env.GAP_HARNESS_EXECUTION_ENABLED!=="true"||process.env.GAP_HARNESS_EMERGENCY_STOP!=="false"){
    return NextResponse.json({error:"Harness execution is held. Staging enablement and emergency-stop controls are required.",code:"HARNESS_EXECUTION_HELD"},{status:503});
  }

  const supabase=await createClient();
  if(!supabase)return NextResponse.json({error:"Authentication service is unavailable."},{status:503});
  const {data:claims}=await supabase.auth.getClaims();
  if(!claims?.claims)return NextResponse.json({error:"Sign in is required."},{status:401});
  const userId=verifiedMfaSubject(claims.claims);
  if(!userId)return NextResponse.json({error:"Verified MFA session required."},{status:403});

  let contractId:string;
  try{
    contractId=(await readStringFields(request,{contractId:{max:36,min:36,required:true}},2048)).contractId;
  }catch(error){
    if(error instanceof RequestContractError)return NextResponse.json({error:error.message,code:error.code},{status:error.status});
    return NextResponse.json({error:"Invalid request."},{status:400});
  }
  if(!uuid.test(contractId))return NextResponse.json({error:"Contract ID is invalid."},{status:400});

  const {data:members,error:memberError}=await supabase.from("organization_members")
    .select("organization_id,role")
    .eq("user_id",userId).limit(101);
  if(memberError||!members)return NextResponse.json({error:"Workspace membership is unavailable."},{status:503});
  const membership=chooseWorkspace(members,(await cookies()).get(WORKSPACE_COOKIE)?.value);
  if(!membership)return NextResponse.json({error:"Select a valid workspace before running the harness."},{status:409});

  const {data:contract,error:contractError}=await supabase.from("contracts")
    .select("id,organization_id,project_id,title,data_classification")
    .eq("id",contractId).eq("organization_id",membership.organization_id).maybeSingle();
  if(contractError||!contract)return NextResponse.json({error:"Contract not found in the selected workspace."},{status:404});
  if(!["public","synthetic"].includes(String(contract.data_classification))){
    return NextResponse.json({error:"The staging Harness² runner accepts only explicitly classified public or synthetic contracts. Confidential and restricted sources remain held."},{status:403});
  }
  if(!["owner","admin","contract_manager","contributor","reviewer"].includes(String(membership.role))){
    return NextResponse.json({error:"Your workspace role cannot initiate a review."},{status:403});
  }

  const [{data:limits,error:limitsError},{data:settings,error:settingsError}] = await Promise.all([
    supabase.from("controlled_ai_limits").select("enabled,emergency_stop,approved_providers,approved_models").eq("organization_id",membership.organization_id).maybeSingle(),
    supabase.from("ai_settings").select("provider,reasoning_model,main_model").eq("organization_id",membership.organization_id).maybeSingle()
  ]);
  if(limitsError||settingsError)return NextResponse.json({error:"AI policy configuration is unavailable."},{status:503});
  if(!limits||!settings||!limits.enabled||limits.emergency_stop){
    return NextResponse.json({error:"Controlled AI is disabled or emergency-stopped for this workspace."},{status:503});
  }
  const model=settings.reasoning_model||settings.main_model;
  if(settings.provider!=="openai"||!limits.approved_providers?.includes("openai")||!limits.approved_models?.includes(model)||!process.env.OPENAI_API_KEY){
    return NextResponse.json({error:"The provider, model or secret is not approved for this staging workspace."},{status:503});
  }
  try{requireConfiguredModel(model,"contract-review");}
  catch{return NextResponse.json({error:"The model has no valid independent staging attestation."},{status:503});}

  const [{data:evidence,error:evidenceError},{data:obligations,error:obligationError}]=await Promise.all([
    supabase.from("evidence").select("id,document_id,document_version_id,source_locator,excerpt,content_hash")
      .eq("organization_id",membership.organization_id).eq("project_id",contract.project_id).eq("contract_id",contract.id).limit(100),
    supabase.from("obligations").select("id,document_version_id,obligation_text,source_locator")
      .eq("organization_id",membership.organization_id).eq("project_id",contract.project_id).eq("contract_id",contract.id).limit(100)
  ]);
  if(evidenceError||obligationError)return NextResponse.json({error:"Contract evidence could not be loaded."},{status:503});
  if(!evidence?.length||!obligations?.length)return NextResponse.json({error:"Reviewed evidence and obligations are both required before a harness cycle."},{status:409});

  const rawVersionIds=[...new Set([...evidence.map(item=>item.document_version_id),...obligations.map(item=>item.document_version_id)])];
  if(rawVersionIds.some(id=>typeof id!=="string"||!id))return NextResponse.json({error:"A source revision link is missing."},{status:409});
  const versionIds=rawVersionIds as string[];
  if(versionIds.length>10)return NextResponse.json({error:"A harness cycle is limited to ten source revisions."},{status:413});
  const {data:versions,error:versionError}=await supabase.from("document_versions")
    .select("id,storage_path,content_hash,byte_size,mime_type,is_current,processing_status,document_id")
    .eq("organization_id",membership.organization_id).eq("is_current",true).eq("processing_status","ready")
    .in("id",versionIds);
  if(versionError||!versions||versions.length!==versionIds.length)return NextResponse.json({error:"Every source revision must be current and marked ready."},{status:409});

  const documentIds=[...new Set(versions.map(version=>version.document_id))];
  const {data:documents,error:documentsError}=await supabase.from("documents")
    .select("id,contract_id,project_id,current_version_id").eq("organization_id",membership.organization_id)
    .eq("contract_id",contract.id).eq("project_id",contract.project_id).in("id",documentIds);
  if(documentsError||!documents||documents.length!==documentIds.length||versions.some(version=>documents.find(document=>document.id===version.document_id)?.current_version_id!==version.id)){
    return NextResponse.json({error:"A source revision is not the current revision of a document in this contract."},{status:409});
  }
  if(versions.some(version=>typeof version.byte_size!=="number"||version.byte_size>20*1024*1024)||versions.reduce((sum,version)=>sum+(version.byte_size||0),0)>50*1024*1024){
    return NextResponse.json({error:"Verified source payload exceeds the staging harness size budget."},{status:413});
  }
  const versionById=new Map(versions.map(version=>[version.id,version]));
  const verifiedVersions=new Set<string>();
  try{
    for(const version of versions){
      const {data:blob,error}=await supabase.storage.from("contract-evidence").download(version.storage_path);
      if(error||!blob)throw new Error("Source unavailable");
      await verifyEvidenceBlob(blob,version);
      verifiedVersions.add(version.id);
    }
  }catch{
    return NextResponse.json({error:"A source fingerprint did not match its stored bytes. The harness was not started.",code:"EVIDENCE_INTEGRITY_HOLD"},{status:409});
  }

  const scopedEvidence=evidence.map(item=>{
    const version=versionById.get(item.document_version_id);
    if(!version||version.document_id!==item.document_id||!verifiedVersions.has(item.document_version_id)||item.content_hash?.toLowerCase()!==version.content_hash?.toLowerCase())return null;
    return {
      id:item.id,orgId:membership.organization_id,contractId:contract.id,projectId:contract.project_id,
      current:version.is_current,ready:version.processing_status==="ready",
      text:String(item.excerpt||item.source_locator||"")
    };
  });
  if(scopedEvidence.some(item=>item===null))return NextResponse.json({error:"Evidence provenance does not match its verified source revision."},{status:409});

  const scopedObligations=obligations.map(item=>{
    const version=versionById.get(item.document_version_id);
    if(!version||!verifiedVersions.has(item.document_version_id))return null;
    return {
      id:item.id,orgId:membership.organization_id,contractId:contract.id,projectId:contract.project_id,
      current:version.is_current,ready:version.processing_status==="ready",
      text:String(item.obligation_text||item.source_locator||"")
    };
  });
  if(scopedObligations.some(item=>item===null))return NextResponse.json({error:"An obligation is not linked to a verified current source revision."},{status:409});

  const evidenceIntegrity=evidence.map(item=>{
    const version=versionById.get(item.document_version_id)!;
    return {
      id:item.id,
      reference:"document-version:"+version.id+"/"+item.source_locator,
      tenantScope:membership.organization_id,
      verified:verifiedVersions.has(version.id),
      contentHash:String(version.content_hash)
    };
  });

  const rpc=async(name:string,args:Record<string,unknown>)=>{
    const {data,error}=await supabase.rpc(name,args);
    return {data,error};
  };
  const requestId=crypto.randomUUID();
  try{
    const result=await controlledReview({
      scope:{
        actorId:userId,orgId:membership.organization_id,contractId:contract.id,
        role:String(membership.role),environment:"staging",
        classification:String(contract.data_classification),projectId:contract.project_id
      },
      verifiedActorId:userId,
      contract:{id:contract.id,orgId:membership.organization_id,projectId:contract.project_id},
      evidence:scopedEvidence as NonNullable<(typeof scopedEvidence)[number]>[],
      obligations:scopedObligations as NonNullable<(typeof scopedObligations)[number]>[],
      evidenceIntegrity,
      requestId
    },{
      rpc,
      audit:createAuditSink(rpc),
      provider:createOpenAIReviewRunner(process.env.OPENAI_API_KEY!,model),
      providerId:"openai",
      checkPolicy:()=>requireConfiguredModel(model,"contract-review"),
      checkStop:()=>({
        environment:process.env.GAP_AI_ENVIRONMENT||"",
        enabled:process.env.GAP_HARNESS_EXECUTION_ENABLED==="true"&&limits.enabled,
        emergencyStop:process.env.GAP_HARNESS_EMERGENCY_STOP!=="false"||limits.emergency_stop
      })
    });
    return NextResponse.json({
      status:result.status,
      calls:result.calls,
      grounded:result.grounded,
      harness:{
        status:result.harness.status,
        blockedAgents:result.harness.blockedAgents,
        incompleteStages:result.harness.incompleteStages,
        evidenceCount:result.harness.evidenceCount,
        requiresIndependentReview:result.harness.requiresIndependentReview,
        releaseAuthorized:false
      },
      reviews:result.reviews
    });
  }catch{
    return NextResponse.json({error:"Controlled staging review failed safely. No release or contractual action was authorized."},{status:503});
  }
}
