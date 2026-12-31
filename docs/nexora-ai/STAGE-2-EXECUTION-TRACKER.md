# NEXORA AI — Stage 2 Execution Tracker

**Stage:** AI conversation and private chat runtime  
**Stage acceptance rule:** Each part requires implementation, an executable test, and recorded evidence. A source-only check cannot certify a production end-to-end path.

| Part | Scope | Status | Evidence / blocker |
|---|---|---|---|
| 1 | Worker request validation, timeout, concurrency and safe failure behavior | Complete (code + CI) | Worker tests include timeout/concurrency regression; latest CI: 11 passed, 0 failed. |
| 2 | Verified-account authorization, trusted owner exception, and private endpoint URL validation | Complete (code + CI) | Gateway policy tests include verification and endpoint tests; latest CI: 11 passed, 0 failed. |
| 3 | Server-only quota access and per-minute quota behavior | Complete (live DB transaction test + source test) | Supabase integration test denied authenticated RPC access, allowed service-role increments 1–10, denied 11, then rolled back. |
| 4 | Legacy API compatibility adapter and safe migration of all frontend consumers | Partial (adapter + CI complete; integration open) | Strict request/response adapter added and tested (5/5). Three frontend call sites still use legacy `nexora-ai-chat`; adapter is not wired to a deployed private gateway. |
| 5 | Arabic, Algerian Darija, French and English quality/safety evaluation against a real private model | Blocked | No private inference host or model artifact is configured; no model evaluation can honestly be run yet. |

## Current stage result

**3 of 5 parts have evidence-backed completion.** Parts 4 and 5 remain open. The stage is not complete.

The private runtime must remain disabled until a model and host exist, compatibility and E2E tests pass, and the owner approves any infrastructure or cost. The current production chat route remains unchanged.

## Required next work

1. Wire the tested compatibility adapter into a separately testable server-side compatibility endpoint while preserving the existing `{ reply }` response contract and rejecting client-supplied provider settings.
2. Add mocked integration tests for legacy request/response compatibility, timeouts, provider failures, quota denial, and no external fallback.
3. Add an evaluation harness and test corpus for Arabic, Algerian Darija, French and English once a real model is available.
4. Switch no production consumer until the private route is configured and E2E tested.
