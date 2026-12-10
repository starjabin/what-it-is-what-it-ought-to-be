# Controlled AI transaction — staging integration

## Implemented boundary

- The Analyst POST route remains `/api/ai/analyze`; it now delegates durable transaction operations to the Supabase Edge Function `controlled-ai-transaction`.
- The Edge Function is deployed to the isolated Supabase project `gap-controls-identity-staging` with JWT verification enabled. It verifies the caller's user session and AAL2 claim, then derives the actor ID server-side.
- Privileged Postgres functions are `SECURITY INVOKER` and executable only by `service_role`. The Edge Function is the only application gateway holding that authority. The browser and ordinary authenticated role have no direct table or RPC access.
- Transaction stages: reserve one job; debit exactly one allowance before each of four specialist calls; record provider/model; validate the structured gap-risk proposal and independent quality review; atomically persist the AI run, output, Under Review gap, evidence links/citations and audit record; fail the reservation if execution does not complete.
- The gap proposal contains WHAT IT IS, WHAT IT OUGHT TO BE, WHY, GAP, IMPACT, ACTION, OWNER, DEADLINE, STATUS, SEVERITY, CONFIDENCE and missing information. A separate quality specialist must return an explicit validation pass. All four specialist summaries, references, missing items, response IDs and the quality decision are persisted in the same transaction with the candidate. The UI receives the cited evidence and obligation IDs.
- Only documents explicitly classified `public` or `synthetic` may enter this staging review. New documents default to `restricted`; revisions must retain the parent's classification.

## Staging resources

- Supabase project: `jwsmsahtbbrugduuzxun` (`gap-controls-identity-staging`).
- Applied migrations: `controlled_ai_transaction`, `controlled_ai_transaction_hardening`, `controlled_ai_gateway_boundary`, `controlled_ai_deny_policies`, `controlled_ai_review_trace`.
- Edge Function: `controlled-ai-transaction`, ACTIVE, version 2, `verify_jwt=true`.
- Vercel application project: `what-it-is-what-it-ought-to-be`, with branch-scoped Preview overrides only for `dev/gap-controlled-ai-transaction`. Those overrides point to the staging Supabase URL and publishable key. The existing production and other preview environment values are not changed.
- The branch masks inherited `OPENAI_API_KEY` and `RESEND_API_KEY`; email and model execution are not permitted from this staging branch.

## Fail-closed state

The application is connected to the staging Supabase project, but model dispatch is intentionally not enabled:

- `GAP_AI_ENVIRONMENT=staging`
- `GAP_AI_EXECUTION_ENABLED=false`
- `GAP_AI_EMERGENCY_STOP=true`
- Branch-scoped `OPENAI_API_KEY` is blank.
- The trusted registry marks `openai/gpt-6.1-sol` as pending, not approved.
- New organization rows receive a controlled AI limits row with execution disabled, emergency stop engaged, and empty provider/model allowlists.
- The staging database currently has zero users and zero organizations. No customer data was created or modified.

## Activation gates — do not bypass

1. Independently approve the model artifact in `production/security/trusted-registry.json` with verified model identity/integrity and an approval record.
2. Add a dedicated staging-only OpenAI key to the branch-scoped Vercel Preview environment; never reuse the production key.
3. Create an AAL2 test user and organization, activate the appropriate test entitlement, and explicitly classify only synthetic fixture documents as `synthetic`.
4. Configure that organization's `controlled_ai_limits` row with the approved provider/model, a bounded monthly attempt cap, and enablement only after the above gates pass.
5. Run the four-call acceptance, verify one debit per call, verify the single atomic candidate/citation/audit transaction, test failure and emergency-stop paths, and have a separate human reviewer inspect the Under Review candidate.
6. Only then may the staging operator change the branch-scoped execution flag and emergency-stop value. Production remains a separate release decision.

## Acceptance status

Database migrations and Edge Function deployment are confirmed. Supabase security and health checks report no current issues after the gateway boundary and deny policies. GitHub CI, TypeScript, build, browser acceptance and a real authenticated synthetic transaction remain to be verified by the branch workflow and staging test user. No live provider transaction has been run.
