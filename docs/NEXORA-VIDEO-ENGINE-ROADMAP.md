# NEXORA Video Engine — Architecture and Delivery Plan

Status: design and integration preparation only. No video model is deployed or connected yet.

## Product goal

NEXORA Video Engine is NEXORA's own video-production system: project management, template orchestration, prompt/storyboard preparation, asset handling, render-job lifecycle, branding checks, and platform exports. This product engine is distinct from owning all base-model weights.

The first usable milestone must generate a real MP4 from a text prompt or image prompt through a self-hosted/open-weight inference worker, with audio added in a later verified milestone. Never label a storyboard, slideshow, or mock preview as AI video generation.

## Model candidate for a no-subscription prototype

Candidate for controlled evaluation: **CogVideoX-2B** from zai-org.

Reasons to evaluate:
- The official model repository states CogVideoX-2B is under Apache 2.0; this is materially simpler for commercial evaluation than the separate CogVideoX license used by some larger variants.
- The current official model card lists 720×480 output, 49 frames (about 6 seconds at 8 fps), English prompts, and Apache 2.0 licensing. Current Diffusers guidance gives a more conservative FP16 inference estimate around 12.5 GB; INT8 can reduce the estimate (around 7.8 GB in the published guide) with speed trade-offs.
- The model is text-to-video for this 2B checkpoint. Arabic and Algerian Arabic prompts need a separately implemented and evaluated translation/normalization stage; this worker prototype currently rejects Arabic prompts rather than silently mistranslating them.
- Six-second output is only a technical proof. The current worker explicitly rejects longer requested durations until multi-shot assembly exists.

Constraints:
- This is a candidate base model, not a NEXORA-owned foundation model.
- The model is not deployed as a free hosted inference API. Open weights do not mean free GPU compute.
- A GPU worker is required; Supabase Edge Functions are not a suitable place to run a multi-billion-parameter video diffusion model.
- The model's short clips and resolution are only an initial technical proof, not the final global-quality target.
- Verify the exact model card, license text, dependencies, and current repository before any production use.

Official references:
- https://github.com/zai-org/CogVideo
- https://huggingface.co/zai-org/CogVideoX-2b
- https://huggingface.co/zai-org/CogVideoX-2b/blob/main/LICENSE

## Proposed system architecture

1. **NEXORA web/mobile client**
   - Create project, choose template, platform, ratio, duration, language, and brand rules.
   - Upload user-authorized images/audio to private project storage.
   - Show explicit generation state and progress; never claim success before a worker returns a validated output.

2. **Supabase control plane**
   - Edge Function authenticates the user JWT and validates ownership, prompt length, allowed media types, and quota.
   - Database stores render jobs and audit-safe status transitions: queued, validating, preparing, generating, encoding, quality_check, completed, failed, cancelled.
   - RLS keeps projects and source assets private to their owner; public system templates are read-only to ordinary users.
   - Private Storage holds inputs and outputs. Signed URLs are short-lived.
   - No provider API keys, service-role keys, or GPU credentials are sent to the browser.

3. **Self-hosted inference worker**
   - Separate Linux + NVIDIA CUDA worker pulls authorized queued jobs.
   - Runs the selected open-weight model, writes intermediate frames to temporary storage, encodes MP4 with FFmpeg, and uploads output to private Storage.
   - Reports progress and structured errors to the control plane.
   - Worker must be idempotent, bounded by per-user quotas, and able to clean up temporary files.
   - The checked-in prototype uses a service-role key only on the GPU host, claims jobs through a service-role-only atomic RPC, renews a worker lease, and writes outputs only into the owner's private Storage folder.

4. **Post-processing pipeline**
   - Validate video container, codec, dimensions, duration, frame rate, audio track, and file size.
   - Add NEXORA logo in a safe area and verify it is present.
   - Add licensed/original music and optional Arabic voiceover only after rights and quality checks.
   - Produce platform-specific exports from a single approved master.

## Ownership strategy

- Phase A: NEXORA owns the workflow, orchestration, template system, project data, renderer integration, quality checks, and user experience.
- Phase B: evaluate an open-weight base model and train a NEXORA LoRA/style adapter on licensed, consented material. This is a NEXORA-specific adapted model, not a model trained from scratch.
- Phase C: only describe the weights as a fully NEXORA-owned foundation model if NEXORA has actually trained and controls the model weights and has documented dataset rights, provenance, evaluation, safety, and reproducible training.

## Delivery phases and acceptance tests

### A0 — Current UI and project foundation
- [x] Dedicated NEXORA AI studio page and template library.
- [x] User-owned templates and project records use existing Supabase tables and owner-scoped RLS.
- [x] Video storyboard is explicitly labelled local planning, not AI generation.
- [x] No automatic call to the OpenAI-backed chat function from video planning.
- [ ] Manual browser/device testing and custom media upload/preview.

### A1 — Render-job control plane
- [x] Add versioned database migration for render jobs, event history, idempotency, and status transitions.
- [x] Add private Storage bucket and owner-folder policies for source/output assets.
- [x] Add service-role-only atomic worker claim RPC with expiring leases and stale-worker recovery.
- [x] Add read-only owner-scoped RLS for job status and event history; ordinary users cannot insert or mutate worker state.
- [x] Deploy authenticated `nexora-video-render` Edge Function for capability reporting and owner-scoped list/status/cancel actions.
- [x] Keep render creation explicitly disabled unless both `NEXORA_VIDEO_RENDER_ENABLED` and `NEXORA_VIDEO_WORKER_READY` are enabled after GPU-worker verification; current deployment returns a clear 503 and does not queue work.
- [x] Add atomic per-user render quotas in a service-role-only database RPC: rolling 24-hour limit of 3 jobs and at most 1 active job per user; idempotency, quota checks, and insertion are serialized by a per-owner transaction advisory lock. Limits are initial guardrails and must be revisited before public launch.
- [ ] Add authenticated Edge Function tests for request-size limits, quota errors, and duplicate submissions.
- [ ] Test authorization failures, duplicate submissions, retries, cancellation, and stale leases with real authenticated sessions.

### A2 — First real self-hosted video proof
- [x] Add a non-deployed Python/CUDA worker prototype, Dockerfile, pinned dependency list, and explicit operational limitations.
- [x] Deploy the authenticated control API with JWT verification enabled; no paid AI provider is called by this function or the worker.
- [x] Add CI static checks for Python syntax and the worker's render/branding/security contract.
- [ ] Obtain a suitable GPU environment without enabling paid usage unless explicitly approved.
- [ ] Run CogVideoX-2B locally/self-hosted and record exact hardware, versions, latency, memory, and quality.
- [ ] Generate at least one short T2V clip and one I2V clip from authorized test assets (the current 2B worker supports T2V only; I2V requires a separate checkpoint and adapter).
- [ ] Verify playable MP4 output with FFmpeg/ffprobe and inspect visual quality.
- [ ] If no suitable free GPU is available, keep the worker un-deployed and do not claim generation works.

### A3 — NEXORA-branded production pipeline
- [ ] Add NEXORA LoRA/style adaptation only after dataset rights and compute are confirmed.
- [ ] Multi-shot generation, consistent characters/products, scene transitions, and edit timeline.
- [ ] Arabic voiceover, captions, music rights checks, logo overlay, and platform exports.
- [ ] Load, security, privacy, and real-device testing.

## Cost policy

No paid inference API, GPU rental, subscription, or cloud deployment may be activated without explicit user approval. Free notebook sessions may be used only as temporary experiments if their terms permit the intended use; they are not a dependable production worker.

## Current truthful status

The existing `nexora-video-sync` Supabase Edge Function imports public YouTube feed metadata; it is not a video generator. The existing `nexora-ai-chat` and `nexora-ai-image` functions call OpenAI APIs; they are not video generators and are not used by this worker. The render-job tables, event log, private bucket, owner-scoped RLS, lease columns, and service-role-only claim RPC are now applied in Supabase and checked into this feature branch. The authenticated `nexora-video-render` Edge Function is deployed with JWT verification; it reports capabilities and provides owner-scoped status/cancel operations, while actual render creation remains disabled until a GPU worker is verified. The Python/CUDA worker is a prototype only: it is not deployed, no GPU is connected, and no MP4 has been generated or verified.


## Current implementation artifacts

- `supabase/migrations/20270101192119_nexora_ai_video_render_job_control_plane_v1.sql`
- `supabase/migrations/20270101192144_nexora_ai_video_worker_lease_and_claim_v1.sql`
- `supabase/migrations/20270101201500_nexora_ai_video_atomic_quotas.sql`
- `workers/nexora-video/worker.py`
- `workers/nexora-video/Dockerfile`
- `workers/nexora-video/requirements.txt`
- `workers/nexora-video/tests/test_worker_contract.py`
- `.github/workflows/nexora-video-worker-check.yml`

The two migrations are applied to the connected Supabase project. Database checks verified the private bucket, RLS and grants; a temporary test job successfully traversed all seven lifecycle events and was removed; a second temporary job was claimed, had its lease expired, and was successfully reclaimed by a second worker with the attempt count incremented. No test jobs remain. The first migration depends on the existing `nexora_ai_video_projects` foundation table, which predates this feature branch and is not yet reconstructed as a checked-in baseline migration. The worker's static checks do not prove GPU inference or a successful MP4 render.


## Render API

The `nexora-video-render` Edge Function requires a valid Supabase JWT and supports `capabilities`, `list`, `status`, and `cancel`. The feature-branch source now calls the service-role-only `nexora_create_ai_video_render_job` RPC for `create`; the RPC atomically enforces a rolling 24-hour limit of 3 render attempts (including cancelled jobs) and a maximum of 1 active job per user, with per-owner advisory locking and idempotency reuse. The SQL contract tests verified first creation, idempotent reuse, active-job rejection, and daily-quota rejection in rolled-back transactions. The Edge Function source change has not yet been deployed or authenticated end-to-end tested. Render creation remains disabled because no GPU worker is connected and `NEXORA_VIDEO_RENDER_ENABLED`, `NEXORA_VIDEO_WORKER_READY`, and `NEXORA_VIDEO_QUOTAS_READY` remain false.

Before enabling creation, connect and verify a GPU worker, validate request-size limits, run authenticated Edge Function and private-storage upload/download tests, and run end-to-end authorization/cancellation/MP4 tests.
