# GAP CONTROLS — Staging execution log

Date: 2026-12-09
Scope: Supabase identity-staging only; no production changes.

## Completed actions

1. Created GitHub branch `release/first-customer-acceptance` from `dev/gap-agent-foundation`.
2. Committed the first-customer release acceptance register:
   - `production/docs/release/first-customer-acceptance.md`
   - Commit: `d2fb83b93f873cc8401638a6594d59a9b6155061`
3. Opened release gate issue #8:
   https://github.com/starjabin/what-it-is-what-it-ought-to-be/issues/8
4. Inspected Supabase staging schema (33 public tables), key RLS policies, public routines, migration history, and deployed Edge Functions (none).
5. Reconfirmed that the security advisor and health advisor checks completed with no findings.
6. Removed the redundant `team_invitations_invitee_select` policy in staging. The remaining `team_invitations_select` policy already grants the same pending, unexpired invitee visibility plus organization-member visibility. This avoids duplicate SELECT policy evaluation and removes the auth RLS init-plan warning.
   - Migration: `20261209144650_remove_redundant_team_invitation_select_policy`
   - Verification: exactly one SELECT policy remains on `public.team_invitations`.
   - Verification: Supabase performance advisor now returns zero warnings.
7. Confirmed that no Supabase Edge Functions are deployed and the legacy AI dispatch remains intentionally held.

8. Fixed the workspace bootstrap ACL defect: `bootstrap_workspace_v3` is now executable by `authenticated` but not `anon`; updated the guarded owner trigger to take email from verified JWT claims and removed the disallowed email-column update from the invoker RPC. Applied staging migrations 016 and 017.
9. Extended the disposable PostgreSQL acceptance suite to exercise the actual bootstrap RPC under restrictive MFA/RLS candidate policies, asserting organization, owner membership, project, contract and idempotent retry. Latest full CI passed: 102 unit tests, GC-05 concurrent reservation fixture, canonical migration/two-tenant/onboarding fixture, npm audit/signatures, SBOM, typecheck, build and Chromium responsive/interaction acceptance.

## Not completed / still release-blocking

- Real email delivery and MFA browser journey were not executed. Connected browser context was unavailable.
- Synthetic two-tenant onboarding and negative access tests were not run.
- AI document processing and Gap Engine remain held by `legacyDispatchAllowed() === false`; no bypass was made.
- No live PDF extraction, evidence/citation, gap review or provider failover test.
- No hosted checkout, signed payment webhook or entitlement lifecycle implementation/acceptance.
- Full RLS/storage/view/SECURITY DEFINER/grant review, restore drill and independent penetration/accessibility reviews remain open.
- OpenAI commercial approval and ChatGPT app review remain external prerequisites.

## Safety and release decision

- No customer data was created.
- No production environment, production database, public domain, billing provider, email provider or customer-facing launch state was changed.
- The redundant RLS policy change was limited to the dedicated Supabase staging project and verified by re-running the advisor.
- **NOT READY FOR FIRST CUSTOMER.** Keep staging private and production unchanged until all seven acceptance gates have verifiable evidence.
