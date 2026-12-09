# Gap Engine MFA enforcement correction

Date: 2026-12-09

The Gap Engine route now uses `verifiedMfaSubject(claims.claims)` instead of accepting any authenticated subject claim. Requests without a valid authenticated AAL2 UUID subject are rejected with HTTP 403 and code `MFA_REQUIRED`.

This aligns the analysis endpoint with the MFA boundary already used by workspace onboarding and document processing.

Important limits:
- `legacyDispatchAllowed()` remains hard-coded to false. This patch does not enable AI dispatch.
- The shared `verifiedMfaSubject` helper has unit coverage in `tests/session-scope.test.mjs`.
- Route-level tests, CI and authenticated browser acceptance remain required.
- No provider calls, customer data, production changes or environment changes were made.
