# NEXORA Video Engine GPU worker (prototype)

**Not deployed. Not GPU-tested. Do not point production traffic at this worker yet.**

This worker is a first text-to-video proof-of-concept adapter for the Supabase render-job queue. It is intentionally separate from Supabase Edge Functions because video diffusion needs a CUDA GPU and long-running compute.

## Prototype limits

- Model: `zai-org/CogVideoX-2b` (candidate only; Apache-2.0 model card).
- Task: text-to-video only. Image-to-video is not wired.
- Prompt: English only. Arabic/Algerian Arabic translation is not implemented.
- Output: approximately 6 seconds, 49 frames at 8 FPS, H.264 MP4.
- The model's native frame geometry is 720x480. Platform aspect ratios are currently cropped/upscaled and may lose quality.
- Audio, narration, subtitles, multi-shot continuity, and long-form assembly are not implemented.
- Adds a small NEXORA wordmark watermark with FFmpeg; this is not yet the final branded export QA pipeline.
- Requires an NVIDIA CUDA GPU with sufficient VRAM. Use the current model card / Diffusers documentation to size hardware; do not assume a free GPU is available.

## Queue protocol

1. Worker authenticates to Supabase using a service-role key held only in the worker environment.
2. Calls `rpc/nexora_claim_ai_video_render_job` to atomically claim one queued job.
3. Renews its lease while generating.
4. Updates job state through the service-role REST API.
5. Uploads the validated MP4 to the private `nexora-ai-video` bucket under `{owner_id}/{job_id}/output.mp4`.
6. Marks a job completed only after FFmpeg/ffprobe validation and successful upload.

## Required environment

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY` (secret; never expose to the browser or commit it)
- `NEXORA_VIDEO_WORKER_ID` (unique per worker)
- Optional: `NEXORA_VIDEO_MODEL_ID`, `NEXORA_VIDEO_STEPS`, `NEXORA_VIDEO_POLL_SECONDS`, `NEXORA_VIDEO_LEASE_SECONDS`

## Local syntax-only check

```bash
python3 -m py_compile worker.py
```

This checks Python syntax only. It does not download model weights, validate CUDA, run inference, produce an MP4, or prove the Supabase worker integration.

## Safety and cost

No GPU rental, hosted inference API, or paid provider is configured by this code. A worker cannot generate anything until a suitable GPU host is explicitly provisioned and the required secrets are installed securely.
