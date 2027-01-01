# NEXORA Owned Image & Video Generation Platform

Status: architecture baseline only — no model is registered, no weights are deployed, and no inference worker is running.

## Ownership objective

NEXORA owns the product surface, orchestration, job lifecycle, policy, storage integration, evaluation, and deployment configuration. Image and video inference must run on compute controlled by NEXORA (dedicated GPU hosts or a private GPU cluster). Open-weight model artifacts may be used only after license, provenance, safety, and commercial-use review. An external hosted generation API is not an acceptable production inference dependency for the independent tier.

Owning the serving stack is not the same as owning the model weights or having trained a foundation model. Any upstream open-weight model must be attributed and recorded as an upstream dependency until NEXORA fine-tunes or trains its own model.

## Verified current baseline (read-only inspection, 2027-01-01)

- `nexora-ai-chat` is an active Supabase Edge Function that calls the OpenAI chat-completions API. It is a chat service, not an image/video inference worker.
- `nexora-video-sync` is an active function that imports public YouTube feed metadata. It does not generate video.
- The product studio page explicitly describes generation as not enabled.
- `public.nexora_ai_model_registry` exists with fields for capabilities, source kind, license reference, artifact digest, runtime adapter version, hardware profile, limits, evaluation report, deployment state, and external-network approval.
- A read-only query returned zero rows from the model registry. Therefore no model is currently registered as deployed there.
- `public.nexora_ai_generation_jobs` has RLS enabled, a constrained capability/status vocabulary, a per-user client-request uniqueness constraint, and only an authenticated SELECT policy for the owning user was returned by the policy catalog query. No matching public/private generation-job or model-management RPC was found by name. No worker consumer was verified.
- No production schema, secrets, deployment, model registry rows, or user data were changed during this inspection.

## Target architecture

1. **Owner control plane** — owner-only model registry, capability toggles, quotas, job inspection, safety settings, rollout/rollback, and audit trail. Browser clients never receive provider credentials or service-role keys.
2. **NEXORA generation API** — authenticated request validation, owner/user authorization, idempotency, request fingerprinting, quotas, safety checks, and durable job creation.
3. **Durable queue** — PostgreSQL job state machine: queued → leased → running → storing → succeeded; retryable failures return to queued; terminal failures become failed. Claims use leases and concurrency-safe locking. Every state transition is auditable.
4. **Private inference workers** — GPU workers deployed on NEXORA-controlled compute, with pinned container/runtime versions and locally mounted, checksum-verified model artifacts. Workers have no public ingress. They pull bounded jobs from the control plane and return only output metadata and private object paths.
5. **Image pipeline** — text-to-image and image-to-image first; later inpainting, outpainting, upscaling, and product-preserving workflows. Model/version and exact prompt/config are recorded per job.
6. **Video pipeline** — text/image-to-video, then frame interpolation, audio, and editing as separately versioned capabilities. Video generation is asynchronous, duration/resolution/frame-rate capped, and cost/VRAM bounded.
7. **Private media storage** — generated outputs are written to a private NEXORA bucket, scanned and validated, then exposed through short-lived authorized URLs. No public object path is trusted as authorization.
8. **Evaluation and release gates** — fixed image/video test sets; prompt adherence, artifact validity, safety, temporal consistency, identity/product consistency, latency, VRAM, failure rate, and per-output compute cost. A model cannot be marked ready until required tests pass.
9. **Observability** — structured metadata only; no secrets, raw auth tokens, or private prompts in ordinary logs. Metrics include queue age, worker health, GPU utilization, generation latency, failures, and storage errors.

## Model selection policy

- Select candidates by capability, commercial license, redistribution/hosting terms, model-card provenance, safety characteristics, hardware fit, and evaluation results.
- Pin exact artifact revisions and SHA-256 digests. Never download mutable `main` artifacts in production.
- Keep image and video model families independently deployable; do not assume one checkpoint supports both.
- Begin with licensed open-weight checkpoints for self-hosted inference. Fine-tuning and NEXORA-specific training are later work and require a lawful, documented dataset, consent/rights review, data governance, and dedicated compute.
- Do not claim NEXORA trained or owns an upstream foundation model merely because NEXORA hosts it.

## Security and operational gates

- Production generation remains disabled until GPU capacity, private networking, secret management, worker authentication, tenant isolation, queue leases, storage policies, content moderation, abuse controls, monitoring, backup/recovery, and incident procedures are verified.
- Workers must not have unrestricted access to the production database. Use a narrowly scoped service identity and explicit job-claim/complete RPC contract.
- Do not run untrusted model code or custom nodes in the production worker image.
- Set maximum input bytes, dimensions, duration, frames, concurrent jobs, per-user quotas, and wall-clock timeouts.
- A worker must never report success before the output is uploaded, verified, and linked to the job.
- Rollback must stop new claims without corrupting already-running jobs.

## Delivery phases

### Phase A — inventory and contract
- [x] Confirm existing AI Edge Functions and distinguish chat, video-feed import, and generation.
- [x] Inspect model registry schema and confirm it currently has no registered model rows.
- [x] Record the architecture and production gates.
- [x] Inspect generation-job constraints and RLS: owner-scoped SELECT policy; no matching generation/model RPC found by name. Triggers and frontend call sites still need review.
- [ ] Define the worker protocol and add isolated contract tests.

### Phase B — self-hosted image MVP
- [ ] Select and approve one commercially suitable open-weight image checkpoint.
- [ ] Build a pinned, reproducible GPU worker image.
- [ ] Deploy to NEXORA-controlled GPU compute.
- [ ] Register the model with verified artifact digest and hardware profile.
- [ ] Implement authenticated image job API, durable worker claims, private storage, and output validation.
- [ ] Pass image quality, safety, isolation, load, and recovery tests.

### Phase C — self-hosted video MVP
- [ ] Select and approve one commercially suitable open-weight video checkpoint.
- [ ] Benchmark VRAM, duration, resolution, throughput, and per-video compute cost.
- [ ] Deploy a separate video worker pool.
- [ ] Implement asynchronous video jobs, progress, cancellation, private storage, and playback.
- [ ] Pass temporal consistency, safety, load, and recovery tests.

### Phase D — NEXORA model differentiation
- [ ] Curate lawful training/evaluation data with provenance and rights records.
- [ ] Fine-tune for NEXORA brand style and supported product workflows.
- [ ] Compare against the upstream baseline using fixed evaluation sets.
- [ ] Promote only if measurable gains and safety gates pass.

## Current truth

This document is an architecture baseline, not an implementation claim. No image/video model has been downloaded, registered, trained, deployed, or tested. No GPU server has been provisioned. Production remains unchanged.
