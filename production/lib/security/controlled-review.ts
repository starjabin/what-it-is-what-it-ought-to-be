import {authorizeReview,assertReviewCapability,type Scope,type ScopedRecord} from "./permission-broker.ts";
import {assertSafePayload} from "./ai-firewall.ts";
import {eventRecord,requireExecutionEnabled,type AuditSink} from "./security-events.ts";
import {reserveExecution,invokeReserved,type Rpc} from "../ai/execution-reservation.ts";
import {executeReview,type Runner} from "../ai/review-orchestrator.ts";
type Result=Awaited<ReturnType<typeof executeReview>>;
type Input={scope:Scope;verifiedActorId:string;contract:{id:string;orgId:string;projectId:string};evidence:ScopedRecord[];obligations:ScopedRecord[];requestId:string;objective:string};
/** Server-side controlled transaction. The authenticated Supabase RPCs enforce AAL2, membership, budget, provider/model allowlists and atomic persistence. */
export async function controlledReview(input:Input,deps:{
 rpc:Rpc;audit:AuditSink;provider:Runner;providerId:string;modelId:string;checkPolicy:()=>void;checkStop:()=>{environment:string;enabled:boolean;emergencyStop:boolean};
 commit:(jobId:string,result:Result)=>Promise<void>;
}):Promise<Result>{
 const ids={requestId:input.requestId,orgId:input.scope.orgId,actorId:input.verifiedActorId};
 const emit=(event:Parameters<typeof eventRecord>[1],reason:Parameters<typeof eventRecord>[2])=>deps.audit(eventRecord(ids,event,reason));
 let reason:Parameters<typeof eventRecord>[2]="scope";
 let committed=false;
 try{
  authorizeReview(input.scope,input.verifiedActorId,input.contract,[...input.evidence,...input.obligations]);
  assertReviewCapability("propose-under-review");
  reason="policy";requireExecutionEnabled(deps.checkStop());deps.checkPolicy();
  reason="firewall";
  const evidence=input.evidence.map(({id,text})=>({id,text})),obligations=input.obligations.map(({id,text})=>({id,text}));
  assertSafePayload({evidence,obligations,objective:input.objective});
  await emit("authorized","none");
  reason="allowance";
  const r=await reserveExecution(deps.rpc,{contractId:input.contract.id,verifiedActorId:input.verifiedActorId,requestId:input.requestId,attempts:4});
  try{
   await emit("reserved","none");
   reason="provider";
   const result=await executeReview({evidence,obligations,objective:input.objective},async task=>{
    requireExecutionEnabled(deps.checkStop());deps.checkPolicy();assertSafePayload({evidence:task.evidence,obligations:task.obligations,prior:task.prior,objective:task.objective});
    return invokeReserved(r,deps.providerId,deps.modelId,task.signal,async()=>{
     requireExecutionEnabled(deps.checkStop());deps.checkPolicy();
     await emit("dispatch","none");
     const output=await deps.provider(task);assertSafePayload(output);return output;
    });
   });
   reason="persistence";
   if(!result.grounded||!result.proposal)throw Error("Review not grounded or proposal incomplete");
   assertSafePayload(result.proposal);
   await deps.commit(r.jobId,result);
   committed=true;
   try { await emit("completed","none"); } catch { throw Error("Committed review; audit reconciliation required"); }
   return result;
  }catch(e){if(!committed)await r.fail();throw e;}
 }catch(e){if(!committed)await emit("blocked",reason);throw e;}
}
