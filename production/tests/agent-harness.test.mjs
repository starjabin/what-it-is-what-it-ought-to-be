import test from "node:test";
import assert from "node:assert/strict";
import { createHarnessPlan, evaluateHarnessCycle, HARNESS_STAGES } from "../lib/ai/agent-harness.ts";

const plannedAgents = ["evidence", "contract", "gap-risk", "quality"];
const evidence = [{ id: "ev-1", reference: "fixture://evidence/1", tenantScope: "tenant-a", verified: true, contentHash: "a".repeat(64) }];
const observations = plannedAgents.map(agent => ({
  agent,
  state: "completed",
  facts: ["Source states the requirement."],
  inferences: ["The requirement may affect acceptance."],
  recommendations: ["Request independent review."],
  evidenceIds: ["ev-1"],
}));
const stages = HARNESS_STAGES.map(stage => ({ stage, state: "passed", reference: `fixture://stage/${stage}` }));
const input = () => ({
  runId: "run-fixture-001",
  tenantScope: "tenant-a",
  plannedAgents: [...plannedAgents],
  observations: observations.map(item => ({ ...item, facts: [...item.facts], inferences: [...item.inferences], recommendations: [...item.recommendations], evidenceIds: [...item.evidenceIds] })),
  evidence: evidence.map(item => ({ ...item })),
  stages: stages.map(item => ({ ...item })),
  repairAttempts: 0,
});

test("Harness plan uses registered agents and no execution privileges", () => {
  const plan = createHarnessPlan();
  assert.deepEqual(plan.plannedAgents, plannedAgents);
  assert.equal(plan.modelCalls, 0);
  assert.equal(plan.privilegedTools, false);
  assert.equal(plan.productionMutation, false);
});

test("complete evidence-backed cycle passes only to independent review", () => {
  const result = evaluateHarnessCycle(input());
  assert.equal(result.status, "passed");
  assert.equal(result.requiresIndependentReview, true);
  assert.equal(result.releaseAuthorized, false);
  assert.equal(result.productionMutation, false);
});

test("untested stage or blocked agent keeps cycle incomplete", () => {
  const candidate = input();
  candidate.stages[2] = { ...candidate.stages[2], state: "not-tested" };
  candidate.observations[0] = { ...candidate.observations[0], state: "blocked", evidenceIds: [] };
  const result = evaluateHarnessCycle(candidate);
  assert.equal(result.status, "incomplete");
  assert.ok(result.blockedAgents.includes("evidence"));
  assert.ok(result.incompleteStages.includes("evaluate"));
  assert.equal(result.requiresIndependentReview, false);
});

test("cross-tenant and unverified evidence are rejected", () => {
  const crossTenant = input();
  crossTenant.evidence[0] = { ...crossTenant.evidence[0], tenantScope: "tenant-b" };
  assert.throws(() => evaluateHarnessCycle(crossTenant), /Cross-tenant/);
  const unverified = input();
  unverified.evidence[0] = { ...unverified.evidence[0], verified: false };
  assert.throws(() => evaluateHarnessCycle(unverified), /Evidence identifiers/);
});

test("duplicate agents, missing stage records and excess repairs are rejected", () => {
  const duplicate = input();
  duplicate.observations[1] = { ...duplicate.observations[1], agent: "evidence" };
  assert.throws(() => evaluateHarnessCycle(duplicate), /exactly one observation/);
  const missingStage = input();
  missingStage.stages.pop();
  assert.throws(() => evaluateHarnessCycle(missingStage), /six harness stages/);
  const overLimit = input();
  overLimit.repairAttempts = 3;
  assert.throws(() => evaluateHarnessCycle(overLimit), /two attempts/);
});

test("unknown agents and completed observations without citations are rejected", () => {
  assert.throws(() => createHarnessPlan(["unregistered"]), /registered agents/);
  const noCitation = input();
  noCitation.observations[0] = { ...noCitation.observations[0], evidenceIds: [] };
  assert.throws(() => evaluateHarnessCycle(noCitation), /observation failed/);
});
