# NEXORA Chat Worker

This is the first executable transport boundary for a private NEXORA chat inference worker.

## Current scope

- Private bearer-token authentication.
- Bounded request parsing and message validation.
- Model allowlisting by exact configured model key.
- Liveness and model-readiness endpoints.
- OpenAI-compatible chat response shape for the NEXORA gateway.
- Safe normalized errors; no prompt or secret logging.
- An injected `LocalChatEngine` interface.
- A private OpenAI-compatible HTTP adapter for a locally hosted runtime, with fixed routes, model key, bearer authentication, bounded response parsing, and abort propagation.
- **No model weights or inference server are included yet.**

## Important deployment boundary

This worker is not deployed and does not generate text until a real local inference engine is connected. It has no external-provider fallback. Do not point production traffic at it yet.

When a reviewed local engine is ready, start it only on a private interface, for example loopback or a private subnet, and provide a strong secret through the process environment/secret manager. Never place the token in browser or mobile code. TLS or a mutually authenticated private proxy is required when traffic crosses hosts.

## Worker startup

`main.ts` wires the authenticated HTTP worker to the private runtime adapter. It reads secrets only from the process environment. Defaults to `127.0.0.1:8081`; an explicit bind address is limited to loopback or RFC1918 IPv4. Do not expose this port to the public internet. Run with Deno permissions restricted to the required environment variables, the chosen listen address/port, and the private runtime host.

Required environment variables: `NEXORA_WORKER_TOKEN`, `NEXORA_PRIVATE_RUNTIME_TOKEN`, `NEXORA_PRIVATE_RUNTIME_URL`, and `NEXORA_MODEL_KEY`. Optional: `NEXORA_WORKER_HOST`, `NEXORA_WORKER_PORT`.

## Engine integration

The provided `private_runtime_adapter.ts` implements the transport side for an OpenAI-compatible private runtime. Configure it only in the worker process with a fixed base URL, a strong bearer token, and a registry-approved model key. HTTPS is required except for loopback HTTP during local development. It uses fixed `/health` and `/v1/chat/completions` paths and rejects redirects.

The runtime itself must still:
- load a reviewed local model artifact pinned by immutable revision and checksum;
- report ready only after the exact artifact is loaded and verified;
- run on a private interface and never fall back to an external provider.

The engine must not accept arbitrary URLs, model paths, shell commands, or user-selected runtime names. Model artifacts must be pinned by immutable revision and checksum, and license review must pass before activation.

## Run policy tests

With Deno 2 installed:

```sh
deno test services/nexora-chat-worker/worker_test.ts
deno test services/nexora-chat-worker/private_runtime_adapter_test.ts
deno test services/nexora-chat-worker/startup_config_test.ts
deno test services/nexora-chat-worker/evaluation_test.ts
```

These tests use a deterministic in-memory test engine. They do not download a model, require a GPU, call a third-party AI service, or prove production readiness.
