# GAP CONTROLS — First-Customer Release Acceptance

Status: OPEN — private staging only. This register is a release-control artifact, not a claim that the listed work has passed.

Baseline inspected: `dev/gap-agent-foundation`, commit `d306f0bd8e99f953385a993d5efc061ddbbce7ed`; Supabase staging project `gap-controls-identity-staging` (`jwsmsahtbbrugduuzxun`); Vercel project `gap-controls-staging`.

## Release rules

- No production changes, public deployment, domain attachment, billing activation, customer invitations or live customer data under this work.
- Use two controlled synthetic identities and clearly labelled synthetic documents only.
- Do not bypass `legacyDispatchAllowed()`, trusted model registry, MFA, RLS or outbound-email security holds.
- Green CI, empty customer tables and a successful synthetic graph test are not proof of first-customer readiness.
- Each test must record exact commit, environment/config fingerprint, steps, expected result, actual result, evidence artifact and reviewer.
- AI outputs are proposals. Human review remains mandatory.

## 1. Identity, email and MFA

**Observed:** Supabase email/password signup, email confirmation callback, sign-in and TOTP enrollment/verification UI exist. Workspace API requires an AAL2 subject. No Supabase Edge Functions are deployed. Outbound invitation email is explicitly held by `outboundEmailAccepted() === false`. Browser interaction could not be run from the connected browser context.

**Acceptance tests**
- [ ] Signup with synthetic user A; verify email delivery, link expiry, callback and safe return path.
- [ ] Reject invalid email, weak password, mismatched confirmation, duplicate signup and expired confirmation.
- [ ] Sign in, enroll TOTP, verify six-digit code; verify AAL1 is denied access to protected workspace/API.
- [ ] Verify wrong/expired code, factor removal/recovery and session refresh behavior.
- [ ] Confirm user A cannot see or act on user B's session.
- [ ] Configure and verify transactional email provider and abuse controls before enabling invitation mail.

**Blockers:** real email provider acceptance and live browser test evidence. Do not send real emails until the outbound-email control is independently accepted.

## 2. Organization, project and contract onboarding

**Observed:** `POST /api/onboarding` requires verified MFA and calls atomic `bootstrap_workspace_v3`; schema includes organizations, organization_members, projects and contracts. Staging initially denied authenticated EXECUTE on this RPC. Migrations 016/017 now grant authenticated-only execution, source owner email from the verified JWT in the guarded owner trigger, and limit profile updates to permitted columns. The disposable PostgreSQL CI fixture now exercises the real RPC under restrictive candidate policies with a synthetic AAL2 identity: organization, owner membership, project, contract and idempotent retry passed. This is not a live Supabase Auth/browser test.

**Acceptance tests**
- [x] Synthetic AAL2 user creates exactly one organization, owner membership, first project and first contract through `bootstrap_workspace_v3`; idempotent retry returns the existing workspace (disposable PostgreSQL CI). Trial billing trigger exists but is not asserted in this test.
- [x] Retry same request; verify idempotency and no duplicate organization, project, contract or owner membership (disposable PostgreSQL CI).
- [ ] Concurrent onboarding requests; verify no duplicate or orphaned records.
- [ ] Invalid currency, oversized fields, missing fields, no session and AAL1 session are rejected.
- [ ] User B creates a separate workspace and cannot discover A's records.
- [ ] Verify organization/project/contract linkage and audit provenance.

**Blockers:** live Supabase Auth/email/MFA browser acceptance, actual cloud onboarding call, duplicate/concurrent request test against staging, and trial billing row assertion remain outstanding.

## 3. AI execution, provider controls and failure recovery

**Observed:** document processing and Gap Engine routes are deliberately held by `legacyDispatchAllowed()`, which always returns false. Trusted model approval requires staging environment and an operator fingerprint. The current analysis route checks evidence, reviewed obligations, billing and citations, but legacy route code is not a safe path to re-enable. No Edge Functions are deployed.

**Required implementation before tests**
- [ ] Design and implement a new versioned AI job adapter with atomic durable reservation, idempotency, tenant/project scope, AAL2, plan allowance, model allowlist and emergency stop.
- [ ] Validate model/provider attestation without pretending a fingerprint proves remote model weights.
- [ ] Treat every uploaded file and extracted string as untrusted prompt content.
- [ ] Use `store:false`, minimum necessary source text, strict JSON schema, bounded tokens/time/size and safe logging.
- [ ] Persist run, outputs, citations, usage and terminal state atomically or through recoverable state machine; no partial “completed” result.
- [ ] Provider timeout, 429/quota, 5xx, malformed output, cancellation and database outage must preserve source and yield honest retryable/held status.
- [ ] Manual contract/gap workflow must remain usable when AI is unavailable.
- [ ] Test primary provider failure and approved secondary provider failover; no silent switch to unapproved model.

**Blocker:** AI execution remains intentionally disabled. Do not flip the legacy switch.

## 4. PDF upload, integrity, extraction, evidence and gap review

**Observed:** document processing code verifies SHA-256 and byte size against the stored revision, restricts input to bounded PDF and extracts clauses, definitions and obligations. It is behind the AI security hold. Evidence, document_versions, obligations, ai_outputs, ai_citations and gaps tables exist. No real extraction journey has been exercised.

**Acceptance tests**
- [ ] Upload synthetic PDF to private bucket; verify path is tenant/project scoped.
- [ ] Compare stored size and SHA-256 to exact uploaded bytes.
- [ ] Reject changed bytes, missing fingerprint, unsupported MIME, oversized PDF and malformed file.
- [ ] Extract clauses/definitions/obligations with page/clause locators; mark uncertain or missing information.
- [ ] Review extraction; only reviewed/ready revisions can feed Gap Engine.
- [ ] Verify each AI citation resolves to the exact evidence row and document revision.
- [ ] Reject hallucinated/foreign evidence IDs and cross-tenant citations.
- [ ] Generate proposed gap in Under Review state; verify no automatic approval or closure.
- [ ] Confirm source revision and audit history remain traceable.

**Blockers:** approved AI job adapter, PDF extraction execution, and end-to-end evidence tests.

## 5. Subscription, checkout, webhook and entitlements

**Observed:** plan catalogue and trial billing records exist. SAR Professional and Business plan rows are present. Billing UI explicitly reports online checkout is not accepted; no checkout or webhook implementation has been accepted.

**Acceptance tests**
- [ ] Choose Saudi-capable payment provider after merchant account approval; do not assume provider access.
- [ ] Create hosted checkout session server-side; amount/currency/plan come from trusted catalogue, never browser input.
- [ ] Verify signed webhook, timestamp/replay protection, event idempotency and subscription lifecycle.
- [ ] Verify payment success/failure/cancel/refund/past-due/renewal and duplicate event behavior.
- [ ] Entitlements enforced server-side for seats, projects, AI runs and storage.
- [ ] A client cannot grant itself a paid plan by direct DB/API call.
- [ ] Verify tax, invoice, refund, cancellation, privacy and customer support disclosures for Saudi/GCC launch.

**Blocker:** no configured/accepted merchant checkout or webhook. No payments or plan changes have been made.

## 6. Tenant isolation, security, recovery and independent acceptance

**Observed:** 33 public tables, RLS enabled on inspected application tables, private helper functions and scoped policies exist. Supabase security advisor returned no findings. The two initial `team_invitations` performance warnings were resolved in staging by removing a redundant invitee SELECT policy; the post-change performance advisor returned zero warnings. Workspace bootstrap RPC grants were corrected and verified in staging: authenticated EXECUTE true, anon EXECUTE false. No Edge Functions are deployed. No security certification is claimed.

**Acceptance tests**
- [ ] Two synthetic organizations: test SELECT/INSERT/UPDATE/DELETE across every tenant-owned table with mismatched org/project/parent IDs.
- [ ] Test direct PostgREST/browser writes, not only UI routes.
- [ ] Verify every exposed view uses security_invoker or is inaccessible to untrusted roles.
- [ ] Inventory all SECURITY DEFINER routines, execute grants, search_path and caller checks.
- [ ] Verify private storage read/list/write/delete and signed URL expiry across tenants.
- [ ] Verify MFA and role restrictions for every sensitive API and database mutation.
- [ ] Verify append-only audit behavior, no self-approval, immutable source revisions and evidence deletion policy.
- [ ] Test backup restore, point-in-time recovery, secrets rotation, provider outage and incident response.
- [x] Resolve the two `team_invitations` performance warnings in staging; post-change advisor reports zero warnings. Continue regression-testing invitation visibility.
- [ ] Independent penetration test, accessibility review and data protection/legal applicability review.

**Blockers:** tenant negative tests, storage tests, view/function/grant inventory, restore drill and independent review not evidenced.

## 7. ChatGPT distribution and controlled launch

**Observed:** optional ChatGPT OAuth button is feature-gated. Repository readiness note says commercial sign-in requires OpenAI approval and configured Supabase custom OIDC provider. It is not currently enabled or approved. Standalone ContractGap identity remains the primary account.

**Acceptance tests**
- [ ] Keep standalone signup/login working without ChatGPT.
- [ ] Obtain OpenAI commercial approval and configure exact OIDC callback/credentials before enabling the button.
- [ ] Test identity-only sign-in, same-email linking, logout, unlink/revoke and failure paths.
- [ ] Treat ChatGPT plan usage as a separate permission/scope; do not assume sign-in grants entitlement.
- [ ] Build and test a private ChatGPT app integration using approved auth/data scopes; keep SaaS system of record independent.
- [ ] Complete app review/submission requirements and make no claim of approval until received.
- [ ] Release only after independent sign-off, production runbook, monitoring, support and rollback are accepted.

**Blocker:** OpenAI commercial approval and app review are external dependencies; no public launch authorized.

## Staging and infrastructure facts

- Vercel staging deployment was previously reported READY and SSO-protected. `GAP_GRAPH_MODE=synthetic-staging`; `GAP_GRAPH_DATABASE_URL` was empty. The synthetic graph is not the customer system of record.
- Supabase staging schema contains 33 public tables; customer/auth/workspace records were empty at last check, which is expected for pre-launch.
- No Edge Functions are deployed.
- Supabase security advisor: no current findings. The `team_invitations` performance warnings were resolved in staging; post-change performance advisor returned zero warnings. Workspace bootstrap permissions are now authenticated-only.
- Browser test execution was not available because the connected browser context was absent.
- No production configuration or production data changed.

## Release decision

**NOT READY FOR FIRST CUSTOMER.** Identity and onboarding components exist but are unverified end-to-end; AI processing is held; checkout is absent; security/tenant negative tests and independent reviews remain outstanding; ChatGPT commercial approval is external. Reassess only against the completed evidence above on an immutable release candidate.


## Coordinated verification — 9 December 2026

Exact application candidate inspected: `dev/gap-mfa-enforcement-repair` at `5a448c3a83710d98d23240415802803bdd12d3dd`. The acceptance-register-only follow-up commit is `863a8c58540634b67c41bca5bb5711bd8bffa214`; it is documentation, not a new application build.

### Verified in this run
- GitHub Actions run [#225](https://github.com/starjabin/what-it-is-what-it-ought-to-be/actions/runs/48330408254): build job completed successfully. Dependency/registry integrity, trusted registry digests, security/compliance inventories, credential scan, 102 unit tests, disposable PostgreSQL reservation and canonical two-tenant/onboarding acceptance, vulnerability gate, npm signatures, SBOM, typecheck, Next.js build and Chromium responsive/interaction checks all passed. The independent inventory approval gate was skipped; it is not a pass.
- Supabase project `gap-controls-identity-staging` (`jwsmsahtbbrugduuzxun`) is `ACTIVE_HEALTHY`, PostgreSQL 17. Migration history includes canonical migrations 001–015, restrictive MFA/project policies, three SF01 guard migrations and the three onboarding/invitation fixes (22 recorded migrations).
- Supabase issue checks for security, performance and health returned complete with no current findings. This does not replace manual tenant, storage, view/function, backup or penetration testing.
- Read-only row-count check returned zero for `auth.users`, organizations, organization_members, projects, contracts, documents, document_versions, obligations, gaps and actions. This is expected pre-launch; no real users or customer records were created.
- Vercel deployment `dpl_HEq7ymeZjXwQH33BKEyGbADVTwin` for the exact application candidate commit is `READY`; preview URL: https://gap-controls-staging-efsubvuwy-starjabin-6889s-projects.vercel.app. Project SSO protection is enabled for all deployments; no custom domains are attached.
- Preview environment inventory shows Supabase URL/publishable key and synthetic graph mode; `GAP_GRAPH_DATABASE_URL` is present but empty. No service-role key or AI provider secret was observed in the preview environment inventory (values were not decrypted).

### Not verified / still held
- Browser-originating session was unavailable, so live signup, email confirmation, TOTP, AAL2 session, workspace creation and authenticated browser journey were not run.
- No email delivery, team invitation, AI execution, real PDF extraction, cited gap creation, paid checkout or webhook was executed.
- A successful deployment build is not proof of runtime authentication or the full customer workflow.
- Keep PR #13 draft, retain the AI dispatch hard hold, and keep production untouched. Issue #14 tracks the onboarding workstream separately.
