# NEXORA AI Chat Access Control — Verification v1

**Date:** 2026-12-31  
**Branch:** `ai/nexora-ai-foundation`  
**Status:** Source change and CI verified; private runtime remains undeployed.

## Security gap corrected

The private AI gateway previously authenticated a Supabase user but did not enforce the platform's explicit account-verification flag before allowing ordinary AI access. This could have allowed an authenticated but unverified account to reach a future enabled private model.

The gateway now:
- Reads the trusted `app_metadata.nexora_verified` value from the Auth user response.
- Requires it to be exactly `true` for ordinary AI capabilities.
- Allows the unverified exception only when the server-side `nexora_delivery_owner` record confirms the account is the configured owner.
- Applies the owner-only video capability check using the same trusted owner lookup.
- Fails closed with a generic 503 if owner verification cannot be completed.

The client cannot provide or override the verification or owner flag.

## Private endpoint validation

The private worker URL validator was extracted into a pure policy function and tested. It accepts a clean HTTPS base URL and normalizes it to the fixed chat path. It rejects HTTP, embedded credentials, query strings, fragments, and malformed URLs.

## Automated test evidence

GitHub Actions run:
https://github.com/NEXORA-DZ-2026/NEXORA-DZ-2026.github.io/actions/runs/53018171209

Observed:
- Gateway policy tests: 11 passed, 0 failed.
- Private chat worker tests: 11 passed, 0 failed.
- Core API contract tests: 9 passed, 0 failed.
- Deployment portability checks: 10/10 passed.
- External origin inventory completed (29 unique origins).
- All workflow steps completed successfully.

## Limits

- Tests validate pure access-policy logic and source integration; they do not call the deployed private gateway.
- No enabled private model, inference host, or private runtime credentials are configured.
- No production deployment, main-branch merge, user-data transfer, or spending occurred.
