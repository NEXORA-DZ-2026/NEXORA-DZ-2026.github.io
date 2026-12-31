# NEXORA AI Chat — Migration Audit v1

**Date:** 2026-12-31  
**Branch:** `ai/nexora-ai-foundation`  
**Status:** Source audit only; no production routing changed.

## Confirmed current frontend call sites

The current `index.html` contains multiple consumers of the legacy Supabase function:

1. Public NEXORA AI chat modal: calls `nexora-ai-chat` with `{ messages }` and reads `reply`.
2. Owner creative/video brief generation: calls `nexora-ai-chat` with `{ messages }` and reads `reply`.
3. Translation/adaptation editor: calls `nexora-ai-chat` with `{ messages }` and reads `reply`.

These are real call sites found in the development branch source. They remain connected to the legacy function.

## Confirmed legacy backend contract

`supabase/functions/nexora-ai-chat/index.ts` currently:
- Validates the Supabase bearer token through Auth.
- Applies the account verification gate.
- Reserves the existing chat quota through the service-role RPC.
- Sends prompts to `https://api.openai.com/v1/chat/completions`.
- Uses `OPENAI_MODEL`, defaulting to `gpt-4o-mini`.
- Returns `{ reply }` to the frontend.

This remains an external model dependency. The current production function was not modified or disabled by this audit.

## New private contract mismatch

The private gateway expects:
- Request: `{ contract_version: "1", capability: "chat.generate", input: { messages } }`
- Response: `{ status: "succeeded", capability: "chat.generate", output: { text } }`

The private gateway response is not the legacy `{ reply }` shape. A compatibility adapter is required before the frontend can switch safely.

## Runtime readiness blockers

- `NEXORA_PRIVATE_RUNTIME_URL` and `NEXORA_PRIVATE_RUNTIME_TOKEN` are not configured.
- No enabled chat model is registered for the private gateway.
- No dedicated inference host or model artifact is deployed.
- No end-to-end request has been completed through the private gateway and worker.
- The worker is a transport/policy boundary with an injected engine; it is not itself a language model.

Therefore the private route must remain disabled and the current production route must remain untouched. Do not silently fall back from a failed private route to an unapproved provider.

## Required next steps

1. Implement and test a server-side legacy-response compatibility adapter for the private gateway.
2. Ensure quota is reserved exactly once, after auth and validation but before inference.
3. Test owner, verified-user, unverified-user, expired-token, quota-exhausted, timeout, and unavailable-runtime cases.
4. Configure an approved private runtime and enabled model only after the model/license/hardware review and explicit approval.
5. Switch one frontend consumer at a time in a controlled test environment; preserve rollback.
6. Verify the three call sites end-to-end before changing the production route.

## Evidence and limitations

- Source files inspected: `index.html`, `supabase/functions/nexora-ai-chat/index.ts`, `supabase/functions/nexora-ai-runtime/index.ts`, `docs/nexora-ai/RUNTIME-CONTRACT-v1.md`, and `docs/nexora-ai/PRIVATE-INFERENCE-WORKER-CONTRACT-v1.md`.
- This is a source-level audit, not a browser network capture or production E2E test.
- No prompts, user media, secrets, or production data were copied to another service.
- No production deployment, main-branch merge, spending, or external runtime activation occurred.
