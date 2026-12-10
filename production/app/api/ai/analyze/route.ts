import {NextResponse} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {verifiedMfaSubject} from "@/lib/security/session-scope";
import {readStringFields} from "@/lib/security/api-input";
import {RequestContractError} from "@/lib/security/request-contract";
import {controlledReview} from "@/lib/security/controlled-review";
import {createAuditSink} from "@/lib/security/audit-rpc";
import {createOpenAIReviewRunner} from "@/lib/ai/openai-review-runner";
import {requireConfiguredModel} from "@/lib/security/trusted-registry";
import type {Rpc} from "@/lib/ai/execution-reservation";

export const runtime="nodejs";
export const maxDuration=120;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function POST(request:Request){
 let gapId:string|null=null;
 try{
  const fields=await readStringFields(request,{contractId:{max:36,min:36,required:true},objective:{max:600,min:1,required:true}},4096);
  if(!uuid.test(fields.contractId))return NextResponse.json({error:"Contract reference is invalid.",code:"INVALID_CONTRACT"},{status:400});
  const supabase=await createClient();
  if(!supabase)return NextResponse.json({error:"Authentication is not configured.",code:"AUTH_UNAVAILABLE"},{status:503});
  const {data:claims,error:claimsError}=await supabase.auth.getClaims();
  if(claimsError||!claims?.claims)return NextResponse.json({error:"Sign in is required.",code:"AUTH_REQUIRED"},{status:401});
  const userId=verifiedMfaSubject(claims.claims);
  if(!userId)return NextResponse.json({error:"Complete multi-factor authentication before running a controlled review.",code:"AAL2_REQUIRED"},{status:403});

  const db=supabase as any;
  const {data:contract,error:contractError}=await db.from("contracts").select("id,organization_id,project_id,title,contract_number").eq("id",fields.contractId).maybeSingle();
  if(contractError||!contract)return NextResponse.json({error:"Contract not found or access denied.",code:"CONTRACT_NOT_FOUND"},{status:404});
  const {data:membership,error:memberError}=await db.from("organization_members").select("organization_id,role").eq("organization_id",contract.organization_id).eq("user_id",userId).maybeSingle();
  if(memberError||!membership)return NextResponse.json({error:"Workspace membership is required.",code:"WORKSPACE_FORBIDDEN"},{status:403});
  if(!["owner","admin","contract_manager","contributor","reviewer"].includes(String(membership.role)))return NextResponse.json({error:"Your workspace role cannot initiate a controlled review.",code:"ROLE_FORBIDDEN"},{status:403});

  const {data:documents,error:documentsError}=await db.from("documents").select("id,data_classification").eq("organization_id",contract.organization_id).eq("contract_id",contract.id).limit(101);
  if(documentsError)throw new Error("Controlled source lookup failed.");
  if(!documents?.length)return NextResponse.json({error:"Upload a contract-linked source document first.",code:"SOURCE_REQUIRED",gate:1},{status:409});
  if(documents.length>100)return NextResponse.json({error:"This contract has more than 100 source documents. Narrow the review scope first.",code:"SOURCE_SCOPE_TOO_LARGE"},{status:413});
  const classifications=new Set<string>(documents.map((d:any)=>String(d.data_classification||"restricted")));
  if([...classifications].some(x=>!["public","synthetic"].includes(x)))return NextResponse.json({error:"Controlled AI currently accepts only documents explicitly classified Public or Synthetic staging data. Confidential and Restricted sources remain blocked.",code:"DATA_CLASSIFICATION_HOLD"},{status:403});
  const classification=classifications.has("synthetic")?"synthetic":"public";
  const documentIds=documents.map((d:any)=>d.id);
  const {data:versions,error:versionsError}=await db.from("document_versions").select("id").eq("organization_id",contract.organization_id).in("document_id",documentIds).eq("is_current",true).eq("processing_status","ready").limit(101);
  if(versionsError)throw new Error("Reviewed revision lookup failed.");
  if(!versions?.length)return NextResponse.json({error:"Process the source and review its current extraction before analysis.",code:"REVIEW_REQUIRED",gate:2},{status:409});
  if(versions.length>100)return NextResponse.json({error:"More than 100 ready revisions are in scope. Narrow the review scope first.",code:"REVISION_SCOPE_TOO_LARGE"},{status:413});
  const versionIds=versions.map((v:any)=>v.id);
  const [{data:evidence,error:evidenceError},{data:obligations,error:obligationError}]=await Promise.all([
   db.from("evidence").select("id,organization_id,contract_id,project_id,document_id,document_version_id,source_locator,excerpt,evidence_kind").eq("organization_id",contract.organization_id).eq("contract_id",contract.id).in("document_version_id",versionIds).limit(100),
   db.from("obligations").select("id,organization_id,contract_id,project_id,document_version_id,source_locator,obligation_text").eq("organization_id",contract.organization_id).eq("contract_id",contract.id).in("document_version_id",versionIds).limit(100)
  ]);
  if(evidenceError||obligationError)throw new Error("Evidence and obligation scope could not be loaded.");
  if(!evidence?.length)return NextResponse.json({error:"No cited evidence is available from the reviewed revisions.",code:"EVIDENCE_REQUIRED",gate:3},{status:409});
  if(!obligations?.length)return NextResponse.json({error:"No reviewed obligations / OUGHT are available.",code:"OBLIGATIONS_REQUIRED",gate:4},{status:409});
  const evidenceRecords=evidence.map((e:any)=>({id:e.id,orgId:e.organization_id,contractId:e.contract_id,projectId:e.project_id,current:true,ready:true,text:[e.source_locator,e.excerpt||""].filter(Boolean).join("\n").slice(0,3000)}));
  const obligationRecords=obligations.map((o:any)=>({id:o.id,orgId:o.organization_id,contractId:o.contract_id,projectId:o.project_id,current:true,ready:true,text:[o.source_locator,o.obligation_text||""].filter(Boolean).join("\n").slice(0,3000)}));
  const requestId=request.headers.get("idempotency-key")||crypto.randomUUID();
  if(!uuid.test(requestId))return NextResponse.json({error:"Idempotency-Key must be a UUID.",code:"INVALID_REQUEST_ID"},{status:400});

  const model=process.env.GAP_AI_MODEL||"gpt-6.1-sol";
  const {data:sessionData,error:sessionError}=await supabase.auth.getSession();
  const accessToken=sessionData.session?.access_token;
  const rawSupabaseUrl=process.env.NEXT_PUBLIC_SUPABASE_URL||"";
  const supabaseUrl=rawSupabaseUrl.endsWith("/")?rawSupabaseUrl.slice(0,-1):rawSupabaseUrl;
  const publishableKey=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||"";
  if(sessionError||!accessToken||!supabaseUrl||!publishableKey)return NextResponse.json({error:"Authenticated staging transaction gateway is unavailable.",code:"GATEWAY_UNAVAILABLE"},{status:503});
  const rpc:Rpc=async(name,args)=>{
   try{
    const response=await fetch(supabaseUrl+"/functions/v1/controlled-ai-transaction",{
     method:"POST",cache:"no-store",
     headers:{apikey:publishableKey,Authorization:"Bearer "+accessToken,"Content-Type":"application/json"},
     body:JSON.stringify({action:name,args})
    });
    const payload=await response.json().catch(()=>null);
    if(!response.ok||!payload)return {data:null,error:"Controlled transaction gateway unavailable"};
    return {data:payload.data??null,error:payload.error??null};
   }catch{return {data:null,error:"Controlled transaction gateway unavailable"};}
  };
  const checkStop=()=>({environment:process.env.GAP_AI_ENVIRONMENT||"disabled",enabled:process.env.GAP_AI_EXECUTION_ENABLED==="true",emergencyStop:process.env.GAP_AI_EMERGENCY_STOP!=="false"});
  const checkPolicy=()=>{
   if(!process.env.OPENAI_API_KEY)throw new Error("AI provider credentials are not configured.");
   requireConfiguredModel(model,"contract-review");
  };
  const provider=createOpenAIReviewRunner(process.env.OPENAI_API_KEY||"",model);
  const result=await controlledReview({
   scope:{actorId:userId,orgId:contract.organization_id,contractId:contract.id,projectId:contract.project_id,role:String(membership.role),environment:"staging",classification},
   verifiedActorId:userId,
   contract:{id:contract.id,orgId:contract.organization_id,projectId:contract.project_id},
   evidence:evidenceRecords,
   obligations:obligationRecords,
   requestId,
   objective:fields.objective
  },{
   rpc,audit:createAuditSink(rpc),provider,providerId:"openai",modelId:model,checkPolicy,checkStop,
   commit:async(jobId,review)=>{
    if(!review.proposal)throw new Error("Structured proposal missing.");
    const {data,error}=await db.rpc("finish_controlled_ai",{
     p_job:jobId,p_provider:"openai",p_model:model,p_response_id:review.responseId,
     p_proposal:review.proposal,p_review_trace:{evidence:{summary:review.reviews.evidence.summary,evidenceIds:review.reviews.evidence.evidenceIds,obligationIds:review.reviews.evidence.obligationIds,missing:review.reviews.evidence.missing,responseId:review.reviews.evidence.responseId??null},contract:{summary:review.reviews.contract.summary,evidenceIds:review.reviews.contract.evidenceIds,obligationIds:review.reviews.contract.obligationIds,missing:review.reviews.contract.missing,responseId:review.reviews.contract.responseId??null},gap:{summary:review.reviews.gap.summary,evidenceIds:review.reviews.gap.evidenceIds,obligationIds:review.reviews.gap.obligationIds,missing:review.reviews.gap.missing,responseId:review.reviews.gap.responseId??null},quality:{summary:review.reviews.quality.summary,evidenceIds:review.reviews.quality.evidenceIds,obligationIds:review.reviews.quality.obligationIds,missing:review.reviews.quality.missing,validationPassed:review.reviews.quality.validationPassed===true,responseId:review.reviews.quality.responseId??null}},p_evidence:review.reviews.gap.evidenceIds,p_obligations:review.reviews.gap.obligationIds
    });
    if(error||typeof data!=="string"||!uuid.test(data))throw new Error("Atomic controlled transaction did not confirm.");
    gapId=data;
   }
  });
  if(!result.proposal)throw new Error("Structured proposal missing.");
  if(!gapId)return NextResponse.json({error:"Review completed without a confirmed persistence reference.",code:"PERSISTENCE_UNCONFIRMED"},{status:503});
  return NextResponse.json({proposal:{...result.proposal,evidence_ids:result.reviews.gap.evidenceIds,obligation_ids:result.reviews.gap.obligationIds},gap_id:gapId,model,response_id:result.responseId||undefined,citation_count:result.reviews.gap.evidenceIds.length,status:"Under Review"});
 }catch(error){
  if(error instanceof RequestContractError)return NextResponse.json({error:error.message,code:error.code},{status:error.status});
  if(gapId)return NextResponse.json({error:"The candidate was committed Under Review, but completion-audit reconciliation is required before treating the transaction as closed.",code:"AUDIT_RECONCILIATION_REQUIRED",gap_id:gapId,status:"Under Review"},{status:202});
  const message=error instanceof Error?error.message:"Controlled review failed safely.";
  const held=/disabled|not configured|not approved|registry denied|AAL2|reservation denied|attempt denied/i.test(message);
  return NextResponse.json({error:held?"Controlled AI is held by a staging security, provider-approval or budget gate.": "Evidence-grounded controlled review failed safely; no candidate was confirmed.",code:held?"AI_SECURITY_HOLD":"CONTROLLED_REVIEW_FAILED",retryable:!held},{status:held?503:502});
 }
}
