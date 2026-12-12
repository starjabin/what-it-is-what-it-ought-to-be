# Harness² staging operations

## Safety posture

This integration is staging-only. The API route is `POST /api/ai/harness/review` and refuses execution unless all of the following are true:

- `GAP_AI_ENVIRONMENT=staging`
- `VERCEL_ENV=preview`
- `GAP_HARNESS_EXECUTION_ENABLED=true`
- `GAP_HARNESS_EMERGENCY_STOP=false`
- A verified AAL2 session and active workspace membership are present.
- The contract is explicitly classified `public` or `synthetic`; existing contracts default to `confidential`.
- The workspace has an enabled `controlled_ai_limits` row, emergency stop is false, and `openai` plus the selected model are explicitly allowlisted.
- The model has a separate, valid staging attestation and a dedicated staging provider credential exists.
- All evidence and obligation records point to current, ready source revisions. The API downloads each unique source revision and verifies SHA-256 and byte size before dispatch.

The development branch's Vercel preview environment deliberately sets the harness execution flag to false, emergency stop to true, and the provider key to a non-secret placeholder. Do not weaken these defaults to make a test pass.

## Execution contract

The authenticated route delegates to `controlledReview`:

1. Verify actor, workspace, contract and record scope.
2. Apply the AI firewall and explicit data-classification gate.
3. Record authorization and reserve exactly four provider attempts.
4. Debit each specialist call immediately before provider dispatch.
5. Run Evidence and Contract independently, then Gap/Risk, then Quality.
6. Evaluate the six Harness² stages.
7. Persist the run, four agent observations, six stage records and evidence fingerprints in one database transaction.
8. Record completion only after the ledger RPC confirms the run ID.

The provider adapter is deliberately raw: reservation and debit authority stay in the controlled-review boundary. No tools, email, contractual commitments, approval or production mutation are available to agents. A passed harness cycle still requires independent human review; `release_authorized` is constrained to false.

## Staging prerequisites before enabling

- Add a dedicated staging-only provider credential through Vercel's secret manager; never copy a production key.
- Obtain independent approval and register the exact model fingerprint for the staging environment.
- Create or identify a synthetic contract and explicitly set its `data_classification` to `synthetic`.
- Upload synthetic source documents, process them, review their extracted obligations and evidence, and ensure source hashes are present.
- Configure the workspace's `controlled_ai_limits` allowlist and budget through the approved administrative process. Keep the emergency stop engaged until the reviewer authorizes the test window.
- Run the end-to-end cycle, inspect the tenant-scoped Harness² ledger and audit events, and obtain independent human acceptance.

## Current known limitations

- The staging identity project currently has no organizations, contracts, evidence or obligations. No authenticated contract cycle has been run against it.
- The staging provider is intentionally unavailable; no live model calls have been made by this integration.
- The API route is registered in the compliance inventory as `not-accepted`.
- The ledger records states and evidence references; the route returns specialist summaries to the authenticated caller but does not approve gaps or create execution work.
