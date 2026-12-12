/**
 * Harness²: deterministic evaluation wrapper for the registered GAP CONTROLS agents.
 * This module plans and evaluates supplied agent observations; it does not execute agents,
 * grant tools, call models, mutate project data, or authorize release.
 */
import { AGENTS, type AgentId } from "./agent-foundation.ts";

export const HARNESS_STAGES = [
  "baseline",
  "probe",
  "evaluate",
  "compare",
  "improve",
  "record",
] as const;

export type HarnessStage = typeof HARNESS_STAGES[number];
export type HarnessState = "passed" | "failed" | "not-tested";
export type AgentObservationState = "completed" | "blocked" | "not-run";

export type HarnessEvidence = {
  id: string;
  reference: string;
  tenantScope: string;
  verified: boolean;
  contentHash: string;
};

export type AgentObservation = {
  agent: AgentId;
  state: AgentObservationState;
  facts: readonly string[];
  inferences: readonly string[];
  recommendations: readonly string[];
  evidenceIds: readonly string[];
};

export type StageEvidence = {
  stage: HarnessStage;
  state: HarnessState;
  reference: string;
};

export type HarnessCycleInput = {
  runId: string;
  tenantScope: string;
  plannedAgents: readonly AgentId[];
  observations: readonly AgentObservation[];
  evidence: readonly HarnessEvidence[];
  stages: readonly StageEvidence[];
  repairAttempts: number;
};

const registered = new Set<string>(AGENTS.map(agent => agent.id));
const nonBlank = (value: unknown): value is string =>
  typeof value === "string" && value.trim().length > 0;

export function createHarnessPlan(agents: readonly AgentId[] = ["evidence", "contract", "gap-risk", "quality"]) {
  if (agents.length === 0 || new Set(agents).size !== agents.length || agents.some(agent => !registered.has(agent))) {
    throw new Error("Harness plan must contain unique registered agents.");
  }
  return {
    version: "1.0" as const,
    runStages: HARNESS_STAGES,
    plannedAgents: [...agents],
    executionMode: "evaluate-supplied-observations" as const,
    modelCalls: 0 as const,
    privilegedTools: false as const,
    productionMutation: false as const,
  };
}

export function evaluateHarnessCycle(input: HarnessCycleInput) {
  if (!nonBlank(input.runId) || !nonBlank(input.tenantScope)) throw new Error("Run identity and tenant scope are required.");
  if (!Number.isInteger(input.repairAttempts) || input.repairAttempts < 0 || input.repairAttempts > 2) {
    throw new Error("Harness repair limit is two attempts.");
  }
  const plan = createHarnessPlan(input.plannedAgents);
  if (input.observations.length !== plan.plannedAgents.length ||
      new Set(input.observations.map(item => item.agent)).size !== input.observations.length ||
      input.observations.some(item => !plan.plannedAgents.includes(item.agent))) {
    throw new Error("Each planned agent must have exactly one observation.");
  }

  const evidenceById = new Map<string, HarnessEvidence>();
  for (const item of input.evidence) {
    if (!nonBlank(item.id) || !nonBlank(item.reference) || !/^[a-f0-9]{64}$/i.test(item.contentHash) || item.verified !== true || evidenceById.has(item.id)) {
      throw new Error("Evidence identifiers and references must be unique and non-empty.");
    }
    if (item.tenantScope !== input.tenantScope) throw new Error("Cross-tenant evidence is not permitted.");
    evidenceById.set(item.id, item);
  }

  const invalidObservations = input.observations.filter(item => {
    if (![ "completed", "blocked", "not-run" ].includes(item.state)) return true;
    if (![item.facts, item.inferences, item.recommendations, item.evidenceIds].every(Array.isArray)) return true;
    if ([...item.facts, ...item.inferences, ...item.recommendations].some(value => !nonBlank(value))) return true;
    if (new Set(item.evidenceIds).size !== item.evidenceIds.length) return true;
    if (item.evidenceIds.some(id => !evidenceById.has(id) || !evidenceById.get(id)?.verified)) return true;
    return item.state === "completed" && item.evidenceIds.length === 0;
  });
  if (invalidObservations.length) throw new Error("Agent observation failed evidence, scope, or output validation.");

  if (input.stages.length !== HARNESS_STAGES.length ||
      new Set(input.stages.map(item => item.stage)).size !== HARNESS_STAGES.length ||
      input.stages.some(item => !HARNESS_STAGES.includes(item.stage) ||
        !["passed", "failed", "not-tested"].includes(item.state) || !nonBlank(item.reference))) {
    throw new Error("All six harness stages require one explicit evidence record.");
  }

  const blockedAgents = input.observations.filter(item => item.state !== "completed").map(item => item.agent);
  const incompleteStages = input.stages.filter(item => item.state !== "passed").map(item => item.stage);
  const status = blockedAgents.length || incompleteStages.length ? "incomplete" : "passed";

  return {
    runId: input.runId,
    version: plan.version,
    status,
    blockedAgents,
    incompleteStages,
    evidenceCount: evidenceById.size,
    repairAttempts: input.repairAttempts,
    requiresIndependentReview: status === "passed",
    productionMutation: false as const,
    releaseAuthorized: false as const,
  };
}
