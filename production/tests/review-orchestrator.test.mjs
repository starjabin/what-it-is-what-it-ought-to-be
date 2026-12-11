import test from "node:test";
import assert from "node:assert/strict";
import { executeReview } from "../lib/ai/review-orchestrator.ts";
const input = {evidence:[{id:"e1",text:"650 mm"}],obligations:[{id:"o1",text:"800 mm required"}]};
const proposal={what_is:"Measured clearance is 650 mm.",what_ought_to_be:"The reviewed obligation requires 800 mm.",why:"The source records differ.",gap:"A 150 mm clearance shortfall is indicated.",impact:"Potential nonconformance; operational impact requires engineering review.",action:"Verify the measurement and resolve the discrepancy under the project quality process.",owner:"Unassigned",deadline:"",status:"Under Review",severity:"High",confidence:"Medium",missing_information:["Confirm measurement method and location."]};
const valid = {summary:"Candidate discrepancy",evidenceIds:["e1"],obligationIds:["o1"],missing:[]};
const runner=async task=>({...valid,...(task.role==="gap-risk"?{proposal,responseId:"resp-test"}:{}),...(task.role==="quality"?{validationPassed:true}:{})});
test("four bounded calls; initial specialists independent and quality sees structured candidate", async()=>{
  const seen=[];
  const result=await executeReview(input,async task=>{seen.push([task.role,task.prior.length,task.maxOutputTokens]);return runner(task);});
  assert.deepEqual(seen,[["evidence",0,1100],["contract",0,1100],["gap-risk",2,1100],["quality",3,1100]]);
  assert.equal(result.calls,4);assert.equal(result.status,"Under Review");assert.equal(result.grounded,true);
  assert.equal(result.proposal.gap,proposal.gap);assert.equal(result.responseId,"resp-test");
});
test("reject unscoped references before synthesis",async()=>{
  const seen=[];
  await assert.rejects(executeReview(input,async t=>{seen.push(t.role);return {...valid,evidenceIds:["other-tenant"],...(t.role==="gap-risk"?{proposal}:{}),...(t.role==="quality"?{validationPassed:true}:{})};}));
  assert.deepEqual(seen,["evidence","contract"]);
});
test("failed specialist prevents downstream execution",async()=>{
  const seen=[];
  await assert.rejects(executeReview(input,async t=>{seen.push(t.role);if(t.role==="contract")throw Error("provider");return runner(t);}));
  assert.equal(seen.length,2);
});
test("timeout aborts the runner and blocks downstream review",async()=>{
  let aborted=0;
  await assert.rejects(executeReview(input,t=>new Promise(()=>t.signal.addEventListener("abort",()=>aborted++)),10));
  assert.equal(aborted,2);
});
test("quality rejection blocks persistence even when source references exist",async()=>{
  const r=await executeReview(input,async t=>({...valid,...(t.role==="gap-risk"?{proposal}:{}),...(t.role==="quality"?{validationPassed:false,missing:["Impact is not evidenced."]}:{})}));
  assert.equal(r.grounded,false);assert.equal(r.status,"Under Review");
});
test("missing citations stay under review, not grounded",async()=>{
  const r=await executeReview(input,async t=>({...valid,evidenceIds:[],obligationIds:[],...(t.role==="gap-risk"?{proposal}:{}),...(t.role==="quality"?{validationPassed:true}:{})}));
  assert.equal(r.grounded,false);assert.equal(r.status,"Under Review");
});
test("missing structured proposal fails closed",async()=>{
 await assert.rejects(executeReview(input,async t=>valid));
});
test("malformed structured proposal fails before quality stage",async()=>{
 let calls=0;
 await assert.rejects(executeReview(input,async t=>{calls++;return {...valid,...(t.role==="gap-risk"?{proposal:{...proposal,what_is:""}}:{})};}));
 assert.equal(calls,3);
});
test("oversized source fails before provider calls",async()=>{
  let calls=0;
  await assert.rejects(executeReview({...input,evidence:[{id:"e1",text:"x".repeat(49000)}]},async()=>{calls++;return valid;}));
  assert.equal(calls,0);
});
test("mutating one runner input cannot alter the other or original",async()=>{
  await executeReview(input,async t=>{assert.equal(t.evidence[0].text,"650 mm");t.evidence[0].text="changed";return runner(t);});
  assert.equal(input.evidence[0].text,"650 mm");
});
