# NEXORA AI — Production Architecture Contract (v1)

## Mission
Build NEXORA AI as a model-owning, model-agnostic intelligence platform. The product must not confuse an orchestration layer or a third-party API with a NEXORA-owned model. Ownership is proven by a reproducible model artifact, license/provenance record, SHA-256 digest, runtime adapter, evaluation report, and deployment record.

## Target architecture
1. **Experience layer** — Arabic RTL chat, multimodal upload, account entitlements, accessible low-bandwidth UI. The chat remains intentionally minimal; tools are invoked by intent and permissions, not by cluttering the composer.
2. **Identity and policy gateway** — JWT verification, origin checks, per-user quotas, role/owner policy, input size limits, abuse controls, audit correlation IDs. Never expose provider credentials to clients.
3. **Orchestration runtime** — versioned request/response contract; model router; context-window budgeting; retrieval; tool planner; tool allowlists; explicit approval gates for destructive/external actions; idempotency keys; timeout/retry/circuit-breaker policy.
4. **Model adapters** — common adapter contract for NEXORA-trained, NEXORA-adapted, approved open-weight hosted, and explicitly approved external models. Provider-specific code must stay behind adapters.
5. **Knowledge and memory** — tenant/user-scoped retrieval, provenance and freshness metadata, user-controlled memory policy, deletion propagation, no cross-user retrieval.
6. **Evaluation and observability** — multilingual quality, groundedness, privacy, safety, tool success, latency, token/cost metrics, model/version regression gates.
7. **Training and release pipeline** — licensed data manifests, deduplication, PII filtering, dataset lineage, reproducible training configs, checkpoint hashes, offline evaluation, staged deployment, rollback.

## Model registry is the source of truth
A model is not deployable unless its registry record contains:
- stable model_key and immutable model_version;
- source_kind and license_reference;
- artifact_sha256 and runtime_adapter_version;
- hardware_profile and limits;
- evaluation_report with suite/run identifiers;
- explicit deployment_state transition: disabled -> staging -> enabled.
External network use must be explicitly approved and recorded. Never seed a fake NEXORA-trained model record.

## Stable API contract
Requests carry request_id, conversation_id, user_id from verified auth only, locale, messages, attachment references, capability request, and optional idempotency_key. Responses carry request_id, reply, model_key/version, finish_reason, safe usage metrics, and structured error code. Do not return secrets, raw provider errors, or internal prompts.

## Reliability and performance
- Set hard timeouts and bounded retries; do not retry non-idempotent tools blindly.
- Stream text when supported; do not block first token on unrelated analytics.
- Cache only public, immutable, non-personal artifacts; never cache private chat output by shared key.
- Keep model routing server-side; degrade safely when an adapter is unavailable.
- Track p50/p95/p99 latency, first-token latency, error rate, timeout rate, quota denials, and evaluation pass rate.
- Use load tests and device tests before claiming a speed or compatibility target.

## Security boundaries
- Treat user content, retrieved documents, and tool output as untrusted data.
- Separate instructions from retrieved content; prevent prompt injection from authorizing tools.
- Apply least privilege to every tool; owner powers require server-side identity checks.
- Never log full prompts, secrets, OTPs, or sensitive attachments by default.
- Enforce RLS and server-only writes for model registry, evaluations, and runtime telemetry.

## Release gates
No model or runtime release is promoted unless:
1. unit, integration, schema, and security tests pass;
2. multilingual and safety evaluation suites pass their thresholds;
3. no critical privacy/security regression exists;
4. latency/error budgets are met under representative load;
5. rollback is tested and prior stable runtime remains available.

## Current truthful state (2027-01-01)
- Existing chat and image edge functions are active.
- Chat currently calls an external OpenAI-compatible API; the inspected function defaults to gpt-4o-mini. It is not a NEXORA-owned foundation model.
- Model registry is currently empty; no NEXORA-owned model artifact has been registered or deployed.
- Evaluation/observability schema has been added, with four suites and ten seed cases. No model evaluation run has been executed yet.
- Local device, production load, and training pipeline validation remain outstanding.
