# NEXORA AI — Independent AI Foundation

## Mission
Build an AI system owned and operated by NEXORA. The long-term target is independent model development and inference for chat, image, video, and voice. The product UI, orchestration, permissions, datasets, evaluation, and deployment controls must remain under NEXORA's control.

## Non-negotiable constraints
- Do not change or disable the production chat or image functions while the replacement is incomplete.
- Do not send user prompts, uploaded media, platform assets, or private data to a new external provider without explicit owner approval.
- Do not incur paid infrastructure, subscriptions, or GPU charges without explicit approval for the exact cost.
- Video generation is owner-only. Enforce this on the server, not only in the UI.
- Never expose service-role keys, model credentials, or private inference endpoints to browsers.
- Every milestone requires reproducible tests and an evidence-based report before production rollout.

## Current verified baseline (2026-12-31)
- Supabase project: `axobukkkzamsejlemzhn`.
- Existing active functions include `nexora-ai-chat` (v3) and `nexora-ai-image` (v2).
- The existing chat and image functions currently use external OpenAI APIs. They remain untouched during the foundation phase.
- `nexora-video-sync` synchronizes video sources; it is not a generative video model.
- No dedicated NEXORA GPU inference host or private video-generation runtime has been provisioned.
- Therefore NEXORA AI is not yet independent at the model/inference layer.

## Target architecture

### 1. NEXORA AI Gateway
A new server-side orchestration layer, separate from existing production functions:
- Validate Supabase user JWTs.
- Resolve roles from trusted server-side authorization data; never trust user-editable metadata.
- Apply per-user quotas, request-size limits, timeouts, and audit records.
- Route only to explicitly enabled NEXORA-managed model runtimes.
- Keep provider/model credentials server-side.
- Fail closed when a model runtime is unavailable; never silently fall back to an unapproved external provider.

### 2. Model runtime interface
Define a stable internal contract independent of any single model:
- `chat.generate`
- `image.generate`
- `image.edit`
- `video.generate`
- `voice.synthesize`
- `voice.transcribe`

Each runtime adapter must declare capabilities, model/version, hardware requirements, input limits, output format, license, and test status. The gateway must not claim a capability until its runtime passes acceptance tests.

### 3. NEXORA-owned data and storage
- Keep generated outputs in NEXORA-controlled Supabase Storage or a later NEXORA-managed object store.
- Store model metadata, version, prompt/job metadata, ownership, status, and evaluation results in protected database tables.
- Do not store private training examples without a documented lawful basis and owner approval.
- Separate inference logs from sensitive prompt/media content; minimize retention.

### 4. Model development path
- Start with an inventory of permissively licensed open-weight models and their actual hardware requirements.
- Use these only as transitional, replaceable research baselines where their licenses allow; do not misrepresent them as NEXORA-trained models.
- Build NEXORA datasets from authorized, licensed, or explicitly contributed material.
- Establish evaluation sets for Arabic (including Algerian Darija), French, and English.
- Fine-tune/adapt where feasible, then progressively train NEXORA models as compute and data become available.
- For video, evaluate open video architectures separately; video inference and training require substantially more compute than ordinary chat.

### 5. Owner-only video controls
- Verify owner identity on the server using a trusted immutable user ID or protected role record.
- Reject non-owner video requests before allocating compute.
- Record who requested each job, model/version, status, and output object.
- Enforce output-size, duration, and concurrency limits.
- Keep generated files private until an authorized publication action.

## Milestones and acceptance criteria

### M0 — Safe foundation (this branch)
- Document architecture, current dependencies, security rules, and milestones.
- No production behavior changes.

### M1 — Runtime contract and capability registry
- Add versioned schemas and a model registry.
- Add automated validation tests.
- No model endpoint is exposed until authentication and authorization tests pass.

### M2 — Private chat runtime
- Select a compatible open-weight baseline after license and hardware review.
- Run it only on approved NEXORA-controlled compute.
- Pass Arabic/Darija/French/English quality, latency, safety, isolation, and load tests.
- Keep existing chat as a separately controlled legacy path until an explicit migration decision.

### M3 — Private image runtime
- Repeat the license, hardware, privacy, quality, and security review for generation and editing.
- Preserve existing daily quotas and user permissions.

### M4 — Private video runtime
- Implement owner-only job submission, queue, worker, cancellation, progress, storage, and audit trail.
- Demonstrate end-to-end MP4 generation on approved compute before enabling the UI.
- No external video API fallback.

### M5 — Voice runtime
- Add transcription and synthesis with the same privacy and authorization standards.

### M6 — NEXORA model training
- Establish curated licensed datasets, reproducible training pipelines, evaluation benchmarks, model cards, and versioned checkpoints.
- Distinguish clearly between models merely hosted by NEXORA, models adapted by NEXORA, and models trained by NEXORA.

### M7 — Controlled migration
- Migrate one capability at a time only after passing acceptance tests.
- Preserve rollback paths.
- Remove external dependencies only after real-world parity and reliability are demonstrated.

## Immediate next engineering tasks
1. Inspect the current AI function contracts and frontend call sites.
2. Design the versioned runtime request/response schemas.
3. Define the protected model registry and job lifecycle.
4. Add security and contract tests before deploying any new runtime.
5. Assess no-cost compute options without uploading NEXORA data or enabling an external service.

## Status
Foundation document only. No Supabase schema, production Edge Function, frontend route, model endpoint, paid service, or production setting has been changed by this milestone.
