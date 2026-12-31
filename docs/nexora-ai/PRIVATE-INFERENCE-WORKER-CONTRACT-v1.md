# NEXORA Private Inference Worker — Contract v1

**Status:** design contract; no worker deployed  
**Branch:** `ai/nexora-ai-foundation`

## Purpose

Define a replaceable, self-hostable inference service that NEXORA's server-side gateway can call. The worker performs model inference only. It does not authenticate end users, decide platform roles, manage quotas, or access the public internet on behalf of a user.

## Trust boundaries

- Public clients call the NEXORA API gateway only.
- The gateway authenticates the user, checks roles and quotas, selects an enabled registry model, and creates/updates the generation job.
- The worker accepts requests only from the gateway over authenticated HTTPS or a private network.
- Model artifacts are mounted/read-only and verified before activation.
- Worker responses return to the gateway; the gateway validates and stores outputs using approved NEXORA storage.
- The worker must not call OpenAI, other hosted AI APIs, or arbitrary URLs.
- Do not expose the worker directly to browsers or mobile clients.

## Service separation

Use separate deployable workers and resource pools for each modality:

| Worker | Responsibility | Authorization owner | Initial status |
|---|---|---|---|
| Chat | Text generation and structured response | Gateway | Contract only |
| Image | Text-to-image and image editing | Gateway; user quota | Not implemented |
| Video | Video generation jobs | Gateway; owner-only check before queue | Not implemented |
| Voice | Speech synthesis and transcription | Gateway; capability policy | Not implemented |

A modality may share common infrastructure libraries, but it must have independent resource limits, queue policies, health checks, and evaluation.

## Internal HTTP contract

### Health

`GET /health/live`

Returns process liveness only. It must not disclose secrets, filesystem paths, model prompts, or internal network topology.

`GET /health/ready`

Returns readiness only when the configured model artifact is loaded and validated. Suggested response:

```json
{
  "status": "ready",
  "worker": "chat",
  "model_key": "nexora-chat-baseline",
  "model_version": "0.1.0"
}
```

### Generate

`POST /v1/chat/completions`

Request from gateway only:

```json
{
  "model": "nexora-chat-baseline",
  "messages": [
    {"role": "system", "content": "NEXORA policy prompt"},
    {"role": "user", "content": "مرحبا"}
  ],
  "temperature": 0.7,
  "max_tokens": 512,
  "request_id": "server-generated-id"
}
```

Response:

```json
{
  "id": "worker-generated-id",
  "model": "nexora-chat-baseline",
  "choices": [
    {"index": 0, "message": {"role": "assistant", "content": "مرحبا بك في NEXORA"}, "finish_reason": "stop"}
  ],
  "usage": {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}
}
```

Token counts must be real when supported; otherwise omit them rather than inventing values.

### Error format

```json
{
  "error": {
    "code": "model_not_ready",
    "message": "The requested model is not ready.",
    "retryable": true,
    "request_id": "server-generated-id"
  }
}
```

Never return stack traces, secrets, prompts, host paths, or raw upstream errors to clients.

## Required controls

- Private network binding by default; no public listener unless explicitly protected by a reviewed gateway.
- Gateway-to-worker authentication using a rotated secret or mutual TLS; never put worker credentials in client code.
- Strict request size, token, timeout, concurrency, and queue limits.
- Allowlist model identifiers from the server-side registry; reject arbitrary model paths and URLs.
- Validate message roles and content types; reject malformed or oversized payloads.
- No arbitrary tool execution, shell execution, file paths, or URL fetching from prompts.
- No prompt or output logging by default. Operational logs contain request IDs, duration, model version, token counts if available, and status only.
- Disable telemetry and external model downloads at runtime unless explicitly reviewed and approved.
- Model files are immutable after checksum verification.
- Health endpoints reveal no sensitive details.
- Graceful shutdown and bounded queue draining.
- Explicit cancellation and timeout handling.
- CPU/RAM/GPU limits and per-modality isolation.
- Model license and dataset provenance recorded in the model card.

## Lifecycle

1. Gateway verifies JWT, role, capability and quota.
2. Gateway resolves a model from the enabled NEXORA registry.
3. Gateway creates a job record and request ID.
4. Gateway sends a bounded request to the private worker.
5. Worker validates the request, runs inference, and returns a normalized response.
6. Gateway validates output, updates job status, and stores approved result.
7. Gateway returns the result or job status to the client.

For long-running image/video/voice jobs, use asynchronous queue semantics rather than holding an edge request open.

## Model activation gate

A registry entry must remain disabled until:
- Exact model artifact and version are present.
- License and permitted commercial/redistribution use are reviewed.
- Artifact checksum is recorded and verified.
- Hardware profile and memory headroom are measured.
- Arabic, Algerian Darija, French and English evaluation is complete for chat.
- Safety, privacy, authorization and load tests pass.
- A rollback procedure is tested.
- Owner explicitly approves deployment and any cost.

## Acceptance tests

- Unauthenticated clients cannot reach the worker.
- A browser/mobile client cannot call the worker directly.
- Wrong token and expired credentials are rejected.
- Unknown model keys and arbitrary URLs are rejected.
- Oversized request and excessive token limits are rejected.
- Worker with missing or invalid model artifact is not ready.
- Worker has no silent external-provider fallback.
- Worker can operate with outbound network disabled after approved artifacts are installed.
- Gateway timeout, worker crash and queue saturation produce safe bounded errors.
- Logs contain no user prompt, secret, or private media.
- Owner-only video authorization is enforced in the gateway before any worker job is created.

## Current limitations

This contract does not create a running worker or provide hardware. The current private gateway still expects a private HTTPS endpoint and token. No endpoint, model artifact, or enabled registry entry is configured. This document is a build specification, not evidence of deployed inference.
