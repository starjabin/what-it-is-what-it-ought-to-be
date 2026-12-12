import test from "node:test";
import assert from "node:assert/strict";
import { persistHarnessCycle } from "../lib/ai/persist-harness-cycle.ts";
import { HARNESS_STAGES } from "../lib/ai/agent-harness.ts";

const org = "11111111-1111-4111-8111-111111111111";
const contract = "22222222-2222-4222-8222-222222222222";
const run = "33333333-3333-4333-8333-333333333333";
const agents = ["evidence","contract","gap-risk","quality"];
const cycle = () => ({
  runId: run,
  tenantScope: org,
  contractId: contract,
  plannedAgents: agents,
  observations: agents.map(agent => ({
    agent, state: "completed", facts: ["verified fact"], inferences: ["bounded inference"],
    recommendations: ["independent review"], evidenceIds: ["44444444-4444-4444-8444-444444444444"]
  })),
  evidence: [{
    id: "44444444-4444-4444-8444-444444444444",
    reference: "document-version:rev-1/page:2",
    tenantScope: org,
    verified: true,
    contentHash: "a".repeat(64)
  }],
  stages: HARNESS_STAGES.map(stage => ({stage,state:"passed",reference:"ledger-ref:"+stage})),
  repairAttempts: 0
});

test("persists only a valid scoped cycle using the atomic authenticated RPC", async () => {
  let call;
  const result = await persistHarnessCycle(async (name,args) => {
    call = {name,args};
    return {data:run,error:null};
  }, cycle());
  assert.equal(result,run);
  assert.equal(call.name,"record_harness_cycle");
  assert.equal(call.args.p_organization,org);
  assert.equal(call.args.p_contract,contract);
  assert.equal(call.args.p_agents.length,4);
  assert.equal(call.args.p_stages.length,6);
  assert.equal(call.args.p_evidence[0].source_hash,"a".repeat(64));
});

test("rejects malformed tenant IDs before calling the database", async () => {
  let calls=0;
  await assert.rejects(persistHarnessCycle(async()=>{calls++;return {data:run,error:null};},{...cycle(),tenantScope:"tenant-a"}),/UUID/);
  assert.equal(calls,0);
});

test("does not claim persistence when the database rejects or returns another ID", async () => {
  await assert.rejects(persistHarnessCycle(async()=>({data:null,error:new Error("RLS denied")}),cycle()),/persistence failed/);
  await assert.rejects(persistHarnessCycle(async()=>({data:"55555555-5555-4555-8555-555555555555",error:null}),cycle()),/persistence failed/);
});
