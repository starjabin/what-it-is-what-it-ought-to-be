import {authorizeReview,assertReviewCapability,type Scope,type ScopedRecord} from "./permission-broker.ts";
import {assertSafePayload} from "./ai-firewall.ts";
import {eventRecord,requireExecutionEnabled,type AuditSink} from "./security-events.ts";
import {reserveExecution,invokeReserved,type Rpc} from "../ai/execution-reservation.ts";
import {executeHarnessedReview} from "../ai/review-orchestrator.ts";
import {evaluateHarnessCycle,type HarnessCycleInput} from "../ai/agent-harness.ts";
import {persistHarnessCycle} from "../ai/persist-harness-cycle.ts";

type Result=Awaited<ReturnType<typeof executeHarnessedReview>>;
type IntegrityRecord={id:string;reference:string;tenantScope:string;verified:boolean;contentHash:string};
type Input={
 scope:Scope;
 verifiedActorId:string;
 contract:{id:string;orgId:string;projectId:string};
 evidence:ScopedRecord[];
 obligations:ScopedRecord[];
 evidenceIntegrity:readonly IntegrityRecord[];
 requestId:string
};

/** Server-owned, synthetic staging transaction. The commit adapter must persist the
 * candidate and supplied Harness² ledger in one database transaction. */
export async function controlledReview(input:Input,deps:{
 rpc:Rpc;
 audit:AuditSink;
 provider:Parameters<typeof executeHarnessedReview>[1];
 providerId:string;
 checkPolicy:()=>void;
 checkStop:()=>{environment:string;enabled:boolean;emergencyStop:boolean};

}):Promise<Result>{
 const ids={requestId:input.requestId,orgId:input.scope.orgId,actorId:input.verifiedActorId};
 const emit=(event:Parameters<typeof eventRecord>[1],reason:Parameters<typeof eventRecord>[2])=>deps.audit(eventRecord(ids,event,reason));
 let reason:Parameters<typeof eventRecord>[2]="scope";
 let committed=false;
 try{
  authorizeReview(input.scope,input.verifiedActorId,input.contract,[...input.evidence,...input.obligations]);
  assertReviewCapability("propose-under-review");
  const integrity=new Map(input.evidenceIntegrity.map(item=>[item.id,item]));
  if(integrity.size!==input.evidence.length||input.evidence.some(item=>!integrity.has(item.id)))throw Error("Evidence integrity metadata is incomplete or duplicated.");
  if(input.evidenceIntegrity.some(item=>item.tenantScope!==input.scope.orgId||item.verified!==true||!item.reference.trim()||!/^[a-f0-9]{64}$/i.test(item.contentHash)))throw Error("Source fingerprint is unverified or outside the active workspace.");
  reason="policy";requireExecutionEnabled(deps.checkStop());deps.checkPolicy();
  reason="firewall";
  const evidence=input.evidence.map(({id,text})=>({id,text}));
  const obligations=input.obligations.map(({id,text})=>({id,text}));
  assertSafePayload({evidence,obligations,evidenceIntegrity:input.evidenceIntegrity});
  await emit("authorized","none");
  reason="allowance";
  const r=await reserveExecution(deps.rpc,{contractId:input.contract.id,verifiedActorId:input.verifiedActorId,requestId:input.requestId,attempts:4});
  try{
   await emit("reserved","none");
   reason="provider";
   const result=await executeHarnessedReview({
    evidence:input.evidence.map(record=>{
      const source=integrity.get(record.id)!;
      return {id:record.id,text:record.text,reference:source.reference,tenantScope:source.tenantScope,verified:source.verified,contentHash:source.contentHash};
    }),
    obligations,
    runId:r.jobId,
    tenantScope:input.scope.orgId
   },async task=>{
    requireExecutionEnabled(deps.checkStop());deps.checkPolicy();assertSafePayload({evidence:task.evidence,obligations:task.obligations,prior:task.prior});
    await emit("dispatch","none");
    return invokeReserved(r,deps.providerId,task.signal,async()=>{
     requireExecutionEnabled(deps.checkStop());deps.checkPolicy();
     const output=await deps.provider(task);assertSafePayload(output);return output;
    });
   });
   if(!result.grounded)throw Error("Review not grounded");
   reason="persistence";
   const ledger:HarnessCycleInput={
    ...result.ledgerInput,
    stages:result.ledgerInput.stages.map(stage=>stage.stage==="record"
      ?{...stage,state:"passed",reference:"atomic-ledger-commit:"+r.jobId}
      :stage)
   };
   const finalResult={...result,harness:evaluateHarnessCycle(ledger),ledgerInput:ledger};
   await persistHarnessCycle(deps.rpc,{...ledger,contractId:input.contract.id});
   committed=true;
   try { await emit("completed","none"); } catch { throw Error("Committed review; audit reconciliation required"); }
   return finalResult;
  }catch(e){if(!committed)await r.fail();throw e;}
 }catch(e){if(!committed)await emit("blocked",reason);throw e;}
}
