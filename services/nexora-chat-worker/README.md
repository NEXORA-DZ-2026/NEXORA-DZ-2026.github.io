# NEXORA Chat Worker

This is the first executable transport boundary for a private NEXORA chat inference worker.

## Current scope

- Private bearer-token authentication.
- Bounded request parsing and message validation.
- Model allowlisting by exact configured model key.
- Liveness and model-readiness endpoints.
- OpenAI-compatible chat response shape for the NEXORA gateway.
- Safe normalized errors; no prompt or secret logging.
- An injected `LocalChatEngine` interface. **No model implementation is included yet.**

## Important deployment boundary

This worker is not deployed and does not generate text until a real local inference engine is connected. It has no external-provider fallback. Do not point production traffic at it yet.

When a reviewed local engine is ready, start it only on a private interface, for example loopback or a private subnet, and provide a strong secret through the process environment/secret manager. Never place the token in browser or mobile code. TLS or a mutually authenticated private proxy is required when traffic crosses hosts.

## Engine integration

Implement `LocalChatEngine` with:
- a fixed `modelKey` matching the server-side NEXORA registry;
- `isReady()` returning true only after the exact artifact is loaded and verified;
- `generate()` calling the local inference runtime only.

The engine must not accept arbitrary URLs, model paths, shell commands, or user-selected runtime names. Model artifacts must be pinned by immutable revision and checksum, and license review must pass before activation.

## Run policy tests

With Deno 2 installed:

```sh
deno test services/nexora-chat-worker/worker_test.ts
```

These tests use a deterministic in-memory test engine. They do not download a model, require a GPU, call a third-party AI service, or prove production readiness.
