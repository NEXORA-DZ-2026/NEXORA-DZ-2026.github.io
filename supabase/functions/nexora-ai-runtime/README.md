# NEXORA AI runtime gateway

Status: **not deployed and not connected to the application**. The gateway is intentionally unavailable until a private NEXORA model runtime is configured and verified.

## Implemented in source

- Validates the Supabase access token by resolving the user through Supabase Auth.
- Accepts only the capability names in `policy.ts`.
- Resolves owner status from the protected `nexora_delivery_owner` singleton table. It does not trust user-editable metadata.
- Rejects `video.generate` for every account except the configured owner, before model lookup or compute allocation.
- Selects enabled models from the server-managed registry and excludes all external-provider model records.
- Enforces request and chat input limits.
- Implements the first synchronous private chat adapter using an OpenAI-compatible local inference protocol at the server-configured `/v1/chat/completions` route. The client cannot supply the runtime URL, model key, or secret.
- Reuses the existing server-side chat quota reservation before inference.
- Has no external-provider fallback. Other modalities return a controlled unavailable response until their own adapters exist.

## Private chat runtime configuration

The deployment will require server-side secrets:

- `NEXORA_PRIVATE_RUNTIME_URL`: HTTPS base URL of a NEXORA-controlled inference host.
- `NEXORA_PRIVATE_RUNTIME_TOKEN`: private bearer token accepted by that host.

The worker must expose an OpenAI-compatible `POST /v1/chat/completions` endpoint and load only a model whose key/version is enabled in the NEXORA registry. The worker must not be publicly exposed without authentication and transport encryption.

No runtime URL or token is committed to GitHub. No user prompts or media are sent anywhere until this function is deployed and configured by the project owner.

## Still required before activation

1. Provision or identify a NEXORA-controlled inference host and install the chosen model artifact.
2. Verify model license, artifact checksum, memory requirements, quality, safety, and Arabic/Algerian Arabic performance.
3. Register the exact model/version as enabled only after evaluation.
4. Configure the private runtime secrets in Supabase Edge Function secrets.
5. Run the Deno policy tests and integration tests against a non-production environment.
6. Review rate limits, concurrency, observability, and data retention.
7. Deploy and connect only after explicit release approval.

The current database registry has no enabled models, and no private inference host is configured. Therefore this source code does not mean that NEXORA AI is already generating with its own model.
