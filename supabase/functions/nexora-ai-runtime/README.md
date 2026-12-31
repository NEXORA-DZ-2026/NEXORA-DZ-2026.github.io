# NEXORA AI runtime gateway scaffold

Status: **not deployed, not connected to the application, and intentionally fail-closed**.

## Current behavior

- Requires a Supabase user JWT and resolves the user through Supabase Auth.
- Accepts only the capability names in `policy.ts`.
- Rejects `video.generate` unless the authenticated user ID matches the server-side NEXORA owner ID.
- Reads enabled models only from `nexora_ai_model_registry` using the server-side service credential.
- Never accepts a model name, provider URL, or runtime URL from the client.
- Does not call an external AI provider and does not create generation jobs.
- Returns a controlled 503 until an enabled model and a reviewed private NEXORA runtime adapter are available.

## Required before activation

1. Implement and review the private runtime adapter and its authentication protocol.
2. Add a real NEXORA model artifact with verified license, checksum, hardware profile, and evaluation report.
3. Add idempotent job creation, lifecycle updates, quotas, cancellation, and output storage.
4. Run `deno test supabase/functions/nexora-ai-runtime/policy_test.ts` and integration tests against a non-production environment.
5. Perform security review and verify owner identity/configuration.
6. Deploy only after explicit release approval. Do not replace the existing chat/image functions as part of this scaffold.

No secrets, model weights, user media, or prompts are stored in this source file.
