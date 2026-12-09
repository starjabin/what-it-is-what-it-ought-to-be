

## Coordinated verification — 9 December 2026

Exact candidate inspected: `dev/gap-mfa-enforcement-repair` at `5a448c3a83710d98d23240415802803bdd12d3dd`.

### Verified in this run
- GitHub Actions run [#225](https://github.com/starjabin/what-it-is-what-it-ought-to-be/actions/runs/48330408254): build job completed successfully. Dependency/registry integrity, trusted registry digests, security/compliance inventories, credential scan, 102 unit tests, disposable PostgreSQL reservation and canonical two-tenant/onboarding acceptance, vulnerability gate, npm signatures, SBOM, typecheck, Next.js build and Chromium responsive/interaction checks all passed. The independent inventory approval gate was skipped; it is not a pass.
- Supabase project `gap-controls-identity-staging` (`jwsmsahtbbrugduuzxun`) is `ACTIVE_HEALTHY`, PostgreSQL 17. Migration history includes canonical migrations 001–015, restrictive MFA/project policies, three SF01 guard migrations and the three onboarding/invitation fixes (22 recorded migrations).
- Supabase issue checks for security, performance and health returned complete with no current findings. This does not replace manual tenant, storage, view/function, backup or penetration testing.
- Read-only row-count check returned zero for `auth.users`, organizations, organization_members, projects, contracts, documents, document_versions, obligations, gaps and actions. This is expected pre-launch; no real users or customer records were created.
- Vercel deployment `dpl_HEq7ymeZjXwQH33BKEyGbADVTwin` for the exact candidate commit is `READY`; preview URL: https://gap-controls-staging-efsubvuwy-starjabin-6889s-projects.vercel.app. Project SSO protection is enabled for all deployments; no custom domains are attached.
- Current preview environment inventory exposes only Supabase URL/publishable key and synthetic graph mode; `GAP_GRAPH_DATABASE_URL` is present but empty. No service-role key or AI provider secret was observed in the preview environment inventory (values were not decrypted).

### Not verified / still held
- Browser-originating session was unavailable, so live signup, email confirmation, TOTP, AAL2 session, workspace creation and authenticated browser journey were not run.
- No email delivery, team invitation, AI execution, real PDF extraction, cited gap creation, paid checkout or webhook was executed.
- The deployment build is successful, not proof of runtime authentication or full customer workflow.
- Keep PR #13 draft, retain the AI dispatch hard hold, and keep production untouched. Issue #14 tracks the onboarding workstream separately.
