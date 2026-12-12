import { evaluateHarnessCycle, type HarnessCycleInput } from "./agent-harness.ts";
import type { Rpc } from "./execution-reservation.ts";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Persist a fully evaluated Harness² cycle through the authenticated, MFA-gated
 * database function. The database re-checks workspace membership, contract scope,
 * evidence hashes and lifecycle completeness in one transaction.
 */
export async function persistHarnessCycle(
  rpc: Rpc,
  input: HarnessCycleInput & { contractId: string }
): Promise<string> {
  if (![input.runId, input.tenantScope, input.contractId].every(value => uuid.test(value))) {
    throw new Error("Harness persistence requires UUID run, workspace and contract identifiers.");
  }
  const evaluation = evaluateHarnessCycle(input);
  const result = await rpc("record_harness_cycle", {
    p_organization: input.tenantScope,
    p_contract: input.contractId,
    p_run_id: input.runId,
    p_status: evaluation.status,
    p_repair_attempts: input.repairAttempts,
    p_agents: input.observations.map(item => ({
      agent_id: item.agent,
      state: item.state,
      evidence_ids: [...item.evidenceIds]
    })),
    p_stages: input.stages.map(item => ({
      stage: item.stage,
      state: item.state,
      reference: item.reference
    })),
    p_evidence: input.evidence.map(item => ({
      evidence_id: item.id,
      source_reference: item.reference,
      source_hash: item.contentHash
    }))
  });
  if (result.error || result.data !== input.runId) {
    throw new Error("Harness cycle persistence failed; no successful ledger record was confirmed.");
  }
  return input.runId;
}
