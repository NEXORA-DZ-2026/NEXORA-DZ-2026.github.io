# NEXORA AI Runtime Contract v1

This contract is an internal design baseline. It is not a deployed API and must not be wired into production until its authentication, authorization, validation, and integration tests pass.

## Gateway request

All requests are authenticated with a Supabase access token over HTTPS. The browser never supplies a model provider URL, secret, or arbitrary runtime identifier.

```json
{
  "contract_version": "1",
  "capability": "chat.generate",
  "input": {
    "messages": [
      { "role": "user", "content": "مرحبا" }
    ]
  },
  "client_request_id": "client-generated-uuid"
}
```

Allowed capability names:
- `chat.generate`
- `image.generate`
- `image.edit`
- `video.generate` (owner-only)
- `voice.synthesize`
- `voice.transcribe`

The gateway selects the runtime from a server-controlled registry. Client input must never override the selected endpoint, model weights path, runtime credentials, or authorization policy.

## Common response

```json
{
  "contract_version": "1",
  "request_id": "server-generated-uuid",
  "status": "succeeded",
  "capability": "chat.generate",
  "model": {
    "id": "registry-controlled-model-id",
    "version": "immutable-version"
  },
  "output": {
    "text": "..."
  },
  "usage": {
    "input_units": 0,
    "output_units": 0
  }
}
```

For asynchronous media generation, return `status: "queued"` and a server-generated `job_id`. Job status is queried through an authenticated endpoint; clients cannot change job ownership or output paths.

## Job lifecycle

Allowed states:
- `queued`
- `validating`
- `running`
- `succeeded`
- `failed`
- `cancel_requested`
- `cancelled`

State changes are server-side only. Terminal states cannot be reopened. Retries must be idempotent and tied to the original authenticated owner and request ID.

## Model registry fields

Each registered runtime needs:
- immutable model ID and version
- capability list
- source and license reference
- artifact checksum
- runtime adapter version
- hardware profile and memory requirements
- maximum input/output sizes and duration
- supported languages and modalities
- safety/evaluation report reference
- deployment state: `disabled`, `staging`, or `enabled`
- owner approval record for any external network dependency

Only `enabled` runtimes can receive jobs. Unknown or disabled capabilities fail closed.

## Authorization rules

1. Validate the bearer token with Supabase Auth; do not accept user IDs asserted in the request body.
2. Resolve owner status from a trusted server-side immutable ID or protected role record. Never use user-editable metadata for privileged authorization.
3. Enforce owner-only access to `video.generate` before queue creation or compute allocation.
4. Enforce existing per-user quota policy at the gateway and again at the job boundary.
5. Validate payload schemas, content types, byte limits, duration limits, and concurrency.
6. Keep model files, internal endpoints, and credentials private.
7. Return generic client errors; keep secrets and upstream internals out of responses.
8. Apply CORS allowlisting, request timeouts, and `Cache-Control: no-store` to private inference responses.

## Error contract

Errors use stable machine-readable codes:
- `unauthorized`
- `forbidden`
- `capability_disabled`
- `invalid_request`
- `quota_exceeded`
- `runtime_unavailable`
- `runtime_timeout`
- `generation_failed`

Do not silently route to an external provider when a private runtime fails.

## Acceptance tests required before deployment

- Missing, malformed, expired, and revoked JWTs are rejected.
- A normal account cannot submit video jobs, including by calling the endpoint directly.
- A client cannot impersonate another user or change job ownership.
- Disabled and unknown models cannot be invoked.
- Prompt and media size limits are enforced server-side.
- Quota exhaustion blocks work before GPU allocation.
- Runtime timeout/failure does not leak secrets or fall back externally.
- Duplicate request IDs do not create duplicate billable jobs.
- Job outputs are inaccessible to other users.
- CORS rejects unapproved origins.
- Existing `nexora-ai-chat` and `nexora-ai-image` behavior remains unchanged during the parallel build.

## Implementation note

Supabase Edge Functions are the authentication, policy, quota, and orchestration boundary; they are not the GPU worker for large video models. Heavy inference must run on a separately provisioned NEXORA-controlled worker/runtime. No such worker is currently provisioned, so no generation capability is marked enabled by this document.
