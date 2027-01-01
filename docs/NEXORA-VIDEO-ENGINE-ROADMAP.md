# NEXORA Video Engine — Architecture and Delivery Plan

Status: design and integration preparation only. No video model is deployed or connected yet.

## Product goal

NEXORA Video Engine is NEXORA's own video-production system: project management, template orchestration, prompt/storyboard preparation, asset handling, render-job lifecycle, branding checks, and platform exports. This product engine is distinct from owning all base-model weights.

The first usable milestone must generate a real MP4 from a text prompt or image prompt through a self-hosted/open-weight inference worker, with audio added in a later verified milestone. Never label a storyboard, slideshow, or mock preview as AI video generation.

## Model candidate for a no-subscription prototype

Candidate for controlled evaluation: **CogVideoX-2B** from zai-org.

Reasons to evaluate:
- The official model repository states CogVideoX-2B is under Apache 2.0; this is materially simpler for commercial evaluation than the separate CogVideoX license used by some larger variants.
- Official project material lists 720×480 output, 49 frames (about 6 seconds at 8 fps), and an optimized Diffusers FP16 inference memory estimate around 12.5 GB; INT8 can reduce the estimate further, with speed trade-offs.
- The official project describes English prompt support. NEXORA would need prompt translation/normalization before inference for Arabic and Algerian Arabic.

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
- [ ] Add versioned database migration for render jobs, status history, and idempotency.
- [ ] Add authenticated Edge Function to create/cancel/read only the caller's jobs.
- [ ] Add quotas, request-size limits, ownership checks, and RLS/security review.
- [ ] Add worker authentication that is separate from user authentication.
- [ ] Test authorization failures, duplicate submissions, retries, cancellation, and stale jobs.

### A2 — First real self-hosted video proof
- [ ] Obtain a suitable GPU environment without enabling paid usage unless explicitly approved.
- [ ] Run CogVideoX-2B locally/self-hosted and record exact hardware, versions, latency, memory, and quality.
- [ ] Generate at least one short T2V clip and one I2V clip from authorized test assets.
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

The existing `nexora-video-sync` Supabase Edge Function imports public YouTube feed metadata; it is not a video generator. The existing `nexora-ai-chat` and `nexora-ai-image` functions call OpenAI APIs; they are not video generators and must not be used for video rendering. Actual MP4 generation remains unimplemented.
