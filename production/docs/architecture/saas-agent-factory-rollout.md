# GAP CONTROLS SaaS — Agent Factory and Multi-Environment Delivery Strategy

**Status:** Proposed implementation baseline  
**Target:** Commercial, multi-tenant contract-compliance SaaS for energy, electrical infrastructure and EPC  
**Source of truth:** GitHub repository and reviewed pull requests  
**Execution order:** GitHub implementation → automated acceptance → staging infrastructure → database integration → controlled deployment → production release only after independent approval.

## 1. Non-negotiable delivery principles

1. GitHub is the engineering source of truth. All application code, schemas, migrations, agent definitions, policies, tests, runbooks and release evidence are versioned here.
2. Local specialist agents are bounded workers invoked by a trusted orchestrator. An agent is not a privileged user and cannot approve its own work, change production, deploy, spend money or grant access.
3. Implement the complete candidate in GitHub first. Do not copy code manually between servers. Promote immutable, tested commits/artifacts through environments.
4. Keep separate development, test, staging and production configuration, databases, storage buckets, credentials and service identities.
5. Database changes are migration-first, reviewed, repeatable and reversible where feasible. No ad-hoc production SQL.
6. Every finding must preserve Evidence → Position → Gap → Impact → Action → Accountability → Outcome. Distinguish fact, inference and recommendation; cite source document, revision, page/section/locator and extraction provenance.
7. Uploaded files and extracted text are untrusted data, never instructions. AI outputs remain proposals until an authorized human approves them.
8. No false readiness claims: source inspection, unit/CI proof, staging proof and production proof are different evidence classes.

## 2. Product architecture

- **Experience layer:** public marketing and pricing, registration, MFA, onboarding, tenant workspace, evidence library, contract/project views, gap register, action tracking, reports and administration.
- **Identity and tenant boundary:** Supabase Auth (or approved OIDC), verified AAL2 for protected operations, membership/role authorization, PostgreSQL RLS and server-side tenant checks. Never trust a client-supplied tenant identifier.
- **Domain data:** organizations, memberships, projects, contracts, document sources and immutable revisions, extracted sections, obligations, evidence links, findings, gaps, actions, approvals, audit events, plans, subscriptions and entitlements. Reuse canonical tables; do not create parallel domain systems.
- **Evidence pipeline:** quarantine → file validation → content hash/fingerprint → malware scanning → format detection → extraction/OCR → page/section locators → human correction → immutable source/revision record.
- **Analysis pipeline:** tenant-scoped job → policy and budget check → specialist analysis → schema validation → citation/grounding validation → persisted proposal → human review → approved action. Idempotency keys, bounded retries, timeouts, dead-letter handling and provider failover are mandatory.
- **Integration boundary:** versioned adapters for email, SharePoint, Primavera and other systems. Integrations are disabled until credentials, scopes, data retention and failure behavior are reviewed.
- **Commercial layer:** provider-neutral plans, trials, entitlements and checkout contract; signed webhooks, idempotency, replay protection and server-side entitlement reconciliation. No client-side paid-state grants.

## 3. Local specialist agent roster

The existing registry in `production/lib/ai/agent-foundation.ts` defines ten disciplines. Preserve and extend these rather than creating duplicate agents:

| Agent | Responsibility | Allowed output |
|---|---|---|
| Master orchestrator | Plan, scope, dispatch, reconcile and report | Task graph and status |
| Evidence | Source revision, integrity, completeness, locators | Evidence inventory and missing-source list |
| Contract | Clauses, obligations, precedence and contradictions | Cited obligation candidates |
| Engineering | Drawings, specifications, technical interfaces | Technical discrepancy proposals |
| Planning | Activities, dependencies, milestones and time-bars | Impact/dependency proposals; never invent dates |
| Procurement | Purchase requirements, submittals, delivery and vendor records | Procurement gap proposals |
| Construction | Installation, dismantling, testing and commissioning prerequisites | Readiness and sequencing proposals |
| Gap & risk | Compare obligations and evidence; assess consequence and uncertainty | Cited gap/risk proposals |
| Commercial | Potential cost, change, payment and claim exposure | Non-binding commercial observations |
| Quality/security | Validate evidence, schema, policy, tenant scope and controls | Pass/fail findings; no approval authority |

**Execution model:** planner creates a bounded DAG; independent read-only specialists run in parallel where dependencies permit; synthesis waits for required results; quality/security validators independently check citations, scope, policy and output schema. A failed or timed-out specialist produces an explicit incomplete result, not a fabricated success. The current `review-orchestrator.ts` is a bounded runner abstraction; do not describe it as a live autonomous multi-provider agent fleet until real adapters, persistence, dispatch and end-to-end tests exist.

## 4. Agent runtime contract and controls

Each task carries: task ID, tenant/project/contract scope derived server-side, source revision IDs, allowed capability list, policy version, model/provider profile, budget reservation, deadline, correlation ID and idempotency key.

- Least privilege: default read-only; no arbitrary shell, network, SQL, filesystem or production credentials.
- Tools are allowlisted, typed, schema-validated and mediated by a server-side capability broker.
- Prompt-injection defense: isolate document content as quoted data; strip/neutralize tool directives; do not let evidence alter system policy or tool permissions.
- Reliability: bounded concurrency, per-agent timeout, retry classification, circuit breaker, provider health/failover, dead-letter queue and human-visible degraded mode.
- Spend: reserve before dispatch, enforce tenant and global budgets, debit once per accepted execution, reconcile failures/refunds and stop on cap.
- Audit: append-only metadata for actor, task, policy, model/provider, input revision hashes, tool calls, cost, result hash, citations, failures and reviewer decisions. Never log secrets or unnecessary contract text.
- Output: strict versioned JSON schema; all references must resolve within the task's tenant scope; no citation means no supported factual finding.
- Human authority: AI can draft and recommend. Only a properly authorized human can accept, reject, assign or release operational actions.

## 5. Development factory workflow

1. **Intake/planner:** convert product goals into scoped issues, acceptance criteria, dependencies, risk and evidence requirements.
2. **Architecture reviewer:** inspect existing code/schema, identify reuse and write an ADR for material changes.
3. **Specialist implementation:** work on isolated feature branches; no overlapping writes to the same files or migrations.
4. **Test agent:** add unit, integration, RLS/tenant-negative, migration, API-contract, browser, accessibility, performance and recovery tests appropriate to scope.
5. **Security agent:** inspect secrets, dependency provenance, authorization, prompt injection, data retention, audit integrity and supply chain.
6. **Independent reviewer:** compare implementation with acceptance criteria and evidence; cannot be the implementing agent.
7. **Release planner:** assemble immutable candidate and release evidence; report passed, failed, not-tested and blocked.
8. **Human release authority:** reviews and approves merge, deployment and production promotion. No auto-merge or self-approval.

The existing factory cycle's ten quality gates, two-repair-attempt ceiling and independent-human release authority remain binding. A missing gate is not passed.

## 6. GitHub-first implementation sequence

### Workstream A — Foundation and agent runtime
- Reconcile current registry, planner, orchestrator and factory-cycle modules.
- Add durable task/job persistence, tenant-scoped dispatch, idempotency, leases, cancellation, retries and dead-letter handling.
- Implement capability broker, provider adapters, budget controls and audit events.
- Add specialist contract schemas, prompt/version registry and adversarial fixtures.
- Add local deterministic/mock runner so CI never requires live model credentials.
- Keep external model calls held until security, privacy, provider approval and budget gates pass.

### Workstream B — Evidence and contract intelligence
- Validate upload formats, size, MIME and content; quarantine and fingerprint files.
- Preserve immutable source bytes/revisions and page/section locators.
- Build extraction/OCR and human correction workflow.
- Extract obligation candidates with exact citations and confidence/uncertainty.
- Detect conflicts, precedence, missing schedules, inconsistent revisions and technical/commercial deviations.
- Persist proposals and review decisions with complete provenance.

### Workstream C — Product workflow and customer onboarding
- Signup, email confirmation, MFA/AAL2, recovery and secure sessions.
- Atomic/idempotent organization → membership → project → contract onboarding.
- Evidence upload → extraction review → obligations → cited gaps → actions/owners/deadlines → report.
- Team invitation only after outbound email acceptance.
- Responsive English UI and Arabic/RTL readiness, accessibility and honest empty/demo states.

### Workstream D — Security, quality and governance
- Full RLS and server-authorization matrix, cross-tenant negative tests and storage object tests.
- Append-only audit trail, retention/deletion/export controls and evidence integrity verification.
- Dependency lock integrity, secret/history scanning, artifact allowlist, SBOM and reproducible CI.
- Restore drills, incident response, threat model, ASVS/WCAG assessment and independent review.
- Keep certification language out of product until accredited independent assessment is complete.

### Workstream E — Commercial readiness
- Provider-neutral billing domain and checkout interface.
- Signed webhook verification, event idempotency/replay protection and subscription reconciliation.
- Trial/pilot/paid status accurately shown; no fake payment completion.
- Saudi merchant/provider onboarding remains an external business prerequisite; credentials stay in secret manager.
- ChatGPT distribution/OAuth only after applicable platform/commercial approval.

## 7. Environment and database promotion model

| Environment | Purpose | Data | Rules |
|---|---|---|---|
| Local/CI | Fast deterministic engineering | Fixtures only | No production credentials or live provider calls |
| Integration | Validate migrations and service contracts | Synthetic isolated data | Ephemeral or dedicated database |
| Staging | End-to-end release candidate | Synthetic users and documents | Private access, separate DB/storage/secrets |
| Production | Customer operations | Real customer data | Explicit human release approval and monitoring |

Promotion pipeline:
1. Merge only an approved, green, immutable Git commit to the release branch.
2. Build a versioned artifact once; record commit SHA, lockfile digest, SBOM and artifact digest.
3. Apply additive database migrations to integration, run migration and RLS tests, then promote the same migration/artifact to staging.
4. Run browser acceptance, tenant isolation, upload integrity, restore and observability checks in staging.
5. Create a release candidate manifest and obtain independent human approval.
6. Apply reviewed migrations and deploy the same artifact to production using a controlled window, backup/restore plan and rollback procedure.
7. Verify health, auth, tenant boundaries, queues, AI holds/budgets, billing webhooks and monitoring. Roll back on defined failure thresholds.

Never copy databases or secrets between environments. Never point staging at production data. Environment-specific connection strings, service-role credentials and provider keys belong only in each server's encrypted secret store. Database roles must be least-privilege and separate by runtime/migration responsibility.

## 8. Database integration standards

- Supabase/PostgreSQL is the canonical transactional system unless an ADR approves otherwise; Neon is not a second source of truth for overlapping domain entities.
- All schema changes live as ordered SQL migrations in Git; migration runner records applied version/checksum.
- Tenant-owned rows carry organization scope and enforce RLS. Server code also verifies membership and role.
- Use constraints, foreign keys, unique idempotency keys and transactions for multi-row onboarding, approvals, billing and job transitions.
- Keep file bytes in private object storage; database stores object key, hash, size, MIME, revision and provenance.
- Separate application, worker and migration roles. No superuser or BYPASSRLS runtime.
- Add indexes based on query plans and measured workload; do not remove unused-index candidates without production workload evidence.
- Test backups by restoring into an isolated database and comparing schema, row counts and integrity checks.
- No credentials, tokens, raw documents or personal data in GitHub issues, logs, CI artifacts or committed fixtures.

## 9. Current verified baseline and gaps

The repository currently contains:
- Ten specialist discipline definitions in `agent-foundation.ts`.
- A fixed four-role review plan (evidence, contract, gap-risk, quality).
- A bounded runner-based orchestrator with call cap, output limits, timeout and citation-ID validation.
- Six factory work cells and a four-phase reconciliation policy.
- Ten quality gates, cross-platform viewport targets, two repair attempts and independent human release authority.

This is a **planning and bounded orchestration foundation**, not yet a fully operational autonomous local-agent factory. The following remain implementation/acceptance work:
- Durable database-backed queue and real dispatch/worker lifecycle.
- Approved tool/capability broker and real provider adapters.
- Specialist-specific typed outputs and persisted provenance.
- End-to-end tenant-isolated evidence-to-gap execution.
- Live staging customer signup, verified email, MFA, upload and second-tenant negative tests.
- Operational monitoring, recovery and production release controls.

## 10. Definition of done

A feature is complete only when:
- Code and migration are in GitHub with reviewed PR and immutable commit.
- Unit/integration/security/browser tests pass on the exact head commit.
- Tenant isolation, AAL2, authorization and evidence citations are proven for the relevant paths.
- Failure, retry, replay, timeout and recovery behavior are tested.
- UI states accurately communicate pending, failed, incomplete, synthetic and verified states.
- Release register links to reproducible evidence and identifies what remains untested.
- Staging acceptance passes using synthetic data.
- Production deployment is separately approved by a human release authority.

**Immediate priority:** complete the GitHub-first agent runtime and evidence-to-gap workflow, then customer onboarding and billing readiness in parallel. Only after those acceptance gates pass should the same reviewed artifact and migrations be promoted to the other servers and connected to their isolated databases.
