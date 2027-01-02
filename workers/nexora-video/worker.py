import json
import os
import re
import subprocess
import threading
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.parse import quote

import requests
import torch
from diffusers import CogVideoXPipeline
from diffusers.utils import export_to_video

SUPABASE_URL = os.environ["SUPABASE_URL"].rstrip("/")
SERVICE_KEY = os.environ["SUPABASE_SERVICE_ROLE_KEY"]
WORKER_ID = os.environ.get("NEXORA_VIDEO_WORKER_ID", f"nexora-gpu-{uuid.uuid4().hex[:12]}")
MODEL_ID = os.environ.get("NEXORA_VIDEO_MODEL_ID", "zai-org/CogVideoX-2b")
POLL_SECONDS = max(3, int(os.environ.get("NEXORA_VIDEO_POLL_SECONDS", "8")))
LEASE_SECONDS = max(180, int(os.environ.get("NEXORA_VIDEO_LEASE_SECONDS", "300")))
INFERENCE_STEPS = max(10, min(50, int(os.environ.get("NEXORA_VIDEO_STEPS", "50"))))
OUTPUT_DIR = Path(os.environ.get("NEXORA_VIDEO_TMP", "/tmp/nexora-video"))
BUCKET = "nexora-ai-video"
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

HEADERS = {
    "apikey": SERVICE_KEY,
    "Authorization": f"Bearer {SERVICE_KEY}",
    "Content-Type": "application/json",
}
PIPELINE = None


class RenderError(Exception):
    def __init__(self, code: str, message: str):
        super().__init__(message)
        self.code = code
        self.message = message[:1800]


def rest(path: str) -> str:
    return f"{SUPABASE_URL}/rest/v1/{path}"


def claim_job():
    response = requests.post(
        rest("rpc/nexora_claim_ai_video_render_job"),
        headers=HEADERS,
        json={"p_worker_id": WORKER_ID},
        timeout=30,
    )
    response.raise_for_status()
    rows = response.json()
    return rows[0] if isinstance(rows, list) and rows else None


def get_job(job_id: str):
    response = requests.get(
        rest("nexora_ai_video_render_jobs"),
        headers=HEADERS,
        params={"id": f"eq.{job_id}", "select": "id,status,cancel_requested,worker_id"},
        timeout=20,
    )
    response.raise_for_status()
    rows = response.json()
    return rows[0] if rows else None


def patch_job(job_id: str, fields: dict):
    params = {"id": f"eq.{job_id}", "worker_id": f"eq.{WORKER_ID}"}
    response = requests.patch(
        rest("nexora_ai_video_render_jobs"),
        headers={**HEADERS, "Prefer": "return=representation"},
        params=params,
        json=fields,
        timeout=30,
    )
    response.raise_for_status()
    rows = response.json()
    if not rows:
        raise RenderError("job_lease_lost", "Worker no longer owns this render job")
    return rows[0]


class LeaseHeartbeat:
    def __init__(self, job_id: str):
        self.job_id = job_id
        self.stop_event = threading.Event()
        self.cancel_event = threading.Event()
        self.thread = threading.Thread(target=self.run, daemon=True)

    def start(self):
        self.thread.start()

    def stop(self):
        self.stop_event.set()
        self.thread.join(timeout=5)

    def run(self):
        while not self.stop_event.wait(45):
            try:
                job = get_job(self.job_id)
                if not job or job.get("worker_id") != WORKER_ID:
                    self.cancel_event.set()
                    return
                if job.get("cancel_requested"):
                    self.cancel_event.set()
                expiry = datetime.now(timezone.utc) + timedelta(seconds=LEASE_SECONDS)
                patch_job(self.job_id, {
                    "heartbeat_at": datetime.now(timezone.utc).isoformat(),
                    "lease_expires_at": expiry.isoformat(),
                })
            except Exception as exc:
                print(f"heartbeat warning: {type(exc).__name__}")


def load_pipeline():
    global PIPELINE
    if PIPELINE is not None:
        return PIPELINE
    if not torch.cuda.is_available():
        raise RenderError("gpu_unavailable", "A CUDA NVIDIA GPU is required; no GPU worker is available")
    PIPELINE = CogVideoXPipeline.from_pretrained(
        MODEL_ID,
        torch_dtype=torch.float16,
    )
    PIPELINE.enable_model_cpu_offload()
    PIPELINE.vae.enable_slicing()
    PIPELINE.vae.enable_tiling()
    return PIPELINE


def check_prompt(job: dict) -> str:
    prompt = str(job.get("prompt") or "").strip()
    if not prompt:
        raise RenderError("empty_prompt", "The video prompt is empty")
    if len(prompt) > 12000:
        raise RenderError("prompt_too_long", "The video prompt exceeds the supported limit")
    if re.search(r"[\u0600-\u06FF]", prompt):
        raise RenderError(
            "english_prompt_required",
            "This prototype model accepts English prompts only. Arabic prompt translation is not connected yet.",
        )
    return prompt


def output_dimensions(aspect: str):
    return {
        "9:16": (720, 1280),
        "16:9": (1280, 720),
        "1:1": (1080, 1080),
        "4:5": (864, 1080),
    }.get(aspect, (720, 1280))


def encode_and_brand(source: Path, destination: Path, aspect: str):
    width, height = output_dimensions(aspect)
    font = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
    vf = (
        f"scale={width}:{height}:force_original_aspect_ratio=increase,"
        f"crop={width}:{height},"
        f"drawtext=fontfile={font}:text='NEXORA':fontcolor=white@0.92:"
        f"fontsize=h*0.032:box=1:boxcolor=black@0.28:boxborderw=10:"
        f"x=w-tw-28:y=h-th-28"
    )
    command = [
        "ffmpeg", "-y", "-i", str(source),
        "-vf", vf, "-an", "-c:v", "libx264", "-preset", "medium",
        "-crf", "19", "-pix_fmt", "yuv420p", "-movflags", "+faststart",
        str(destination),
    ]
    result = subprocess.run(command, capture_output=True, text=True, timeout=300)
    if result.returncode != 0:
        raise RenderError("video_encoding_failed", "FFmpeg could not encode the MP4 output")


def validate_mp4(path: Path):
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries",
         "format=duration,size:stream=codec_name,codec_type,width,height",
         "-of", "json", str(path)],
        capture_output=True, text=True, timeout=30,
    )
    if result.returncode != 0:
        raise RenderError("mp4_validation_failed", "ffprobe could not inspect the generated file")
    data = json.loads(result.stdout)
    video = next((s for s in data.get("streams", []) if s.get("codec_type") == "video"), None)
    if not video or video.get("codec_name") != "h264":
        raise RenderError("mp4_validation_failed", "Output is missing a valid H.264 video stream")
    duration = float(data.get("format", {}).get("duration", 0))
    size = int(data.get("format", {}).get("size", 0))
    if duration < 4 or duration > 8 or size <= 0 or size > 250 * 1024 * 1024:
        raise RenderError("mp4_validation_failed", "Output duration or file size is outside prototype limits")
    return data


def upload_output(path: Path, object_path: str):
    encoded_path = quote(object_path, safe="/")
    url = f"{SUPABASE_URL}/storage/v1/object/{BUCKET}/{encoded_path}"
    headers = {
        **HEADERS,
        "Content-Type": "video/mp4",
        "x-upsert": "true",
    }
    with path.open("rb") as handle:
        response = requests.post(url, headers=headers, data=handle, timeout=300)
    response.raise_for_status()


def process_job(job: dict):
    job_id = job["id"]
    owner_id = job["owner_id"]
    heartbeat = LeaseHeartbeat(job_id)
    work_dir = OUTPUT_DIR / job_id
    work_dir.mkdir(parents=True, exist_ok=True)
    raw_path = work_dir / "raw.mp4"
    final_path = work_dir / "nexora-output.mp4"

    heartbeat.start()
    try:
        if int(job.get("requested_duration_seconds") or 6) > 6:
            raise RenderError(
                "model_duration_limit",
                "The current CogVideoX-2B prototype creates approximately six-second clips; longer multi-scene assembly is not implemented.",
            )
        if job.get("input_media_paths"):
            raise RenderError("image_to_video_not_supported", "This prototype worker currently supports text-to-video only; image-to-video is not implemented.")
        prompt = check_prompt(job)
        if heartbeat.cancel_event.is_set():
            raise RenderError("cancelled", "The render job was cancelled")

        patch_job(job_id, {
            "status": "preparing",
            "progress": 5,
            "model_key": "cogvideox-2b",
            "heartbeat_at": datetime.now(timezone.utc).isoformat(),
            "lease_expires_at": (datetime.now(timezone.utc) + timedelta(seconds=LEASE_SECONDS)).isoformat(),
        })
        pipeline = load_pipeline()

        patch_job(job_id, {
            "status": "generating",
            "progress": 10,
            "heartbeat_at": datetime.now(timezone.utc).isoformat(),
            "lease_expires_at": (datetime.now(timezone.utc) + timedelta(seconds=LEASE_SECONDS)).isoformat(),
        })
        seed = int((job.get("request_metadata") or {}).get("seed", 42))
        result = pipeline(
            prompt=prompt,
            num_videos_per_prompt=1,
            num_inference_steps=INFERENCE_STEPS,
            num_frames=49,
            guidance_scale=6,
            generator=torch.Generator(device="cuda").manual_seed(seed),
        )
        if heartbeat.cancel_event.is_set():
            patch_job(job_id, {"status": "cancelled", "progress": 10})
            return
        export_to_video(result.frames[0], str(raw_path), fps=8)

        patch_job(job_id, {
            "status": "encoding",
            "progress": 82,
            "heartbeat_at": datetime.now(timezone.utc).isoformat(),
            "lease_expires_at": (datetime.now(timezone.utc) + timedelta(seconds=LEASE_SECONDS)).isoformat(),
        })
        encode_and_brand(raw_path, final_path, job.get("aspect_ratio") or "9:16")

        patch_job(job_id, {"status": "quality_check", "progress": 95})
        validate_mp4(final_path)
        if heartbeat.cancel_event.is_set():
            patch_job(job_id, {"status": "cancelled", "progress": 95})
            return

        object_path = f"{owner_id}/{job_id}/output.mp4"
        upload_output(final_path, object_path)
        patch_job(job_id, {
            "status": "completed",
            "progress": 100,
            "output_object_path": object_path,
            "error_code": None,
            "error_message": None,
            "lease_expires_at": None,
            "heartbeat_at": datetime.now(timezone.utc).isoformat(),
        })
        print(f"completed render job {job_id}")
    except RenderError as exc:
        try:
            current = get_job(job_id)
            if current and current.get("status") not in ("completed", "failed", "cancelled"):
                status = "cancelled" if exc.code == "cancelled" else "failed"
                patch_job(job_id, {
                    "status": status,
                    "error_code": exc.code,
                    "error_message": exc.message,
                    "lease_expires_at": None,
                })
        except Exception as update_exc:
            print(f"job failure update warning: {type(update_exc).__name__}")
        print(f"render job {job_id} failed: {exc.code}")
    except Exception as exc:
        try:
            current = get_job(job_id)
            if current and current.get("status") not in ("completed", "failed", "cancelled"):
                patch_job(job_id, {
                    "status": "failed",
                    "error_code": "worker_internal_error",
                    "error_message": "The render worker encountered an internal error",
                    "lease_expires_at": None,
                })
        except Exception as update_exc:
            print(f"job failure update warning: {type(update_exc).__name__}")
        print(f"render job {job_id} failed: {type(exc).__name__}")
    finally:
        heartbeat.stop()
        for path in (raw_path, final_path):
            try:
                path.unlink(missing_ok=True)
            except OSError:
                pass
        try:
            work_dir.rmdir()
        except OSError:
            pass


def main():
    if not SUPABASE_URL or not SERVICE_KEY:
        raise SystemExit("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required")
    if not torch.cuda.is_available():
        raise SystemExit("NEXORA Video Engine worker requires a CUDA NVIDIA GPU; refusing to run in CPU fallback mode")
    print(f"NEXORA Video Engine worker {WORKER_ID} starting; model={MODEL_ID}")
    while True:
        try:
            job = claim_job()
            if job:
                process_job(job)
            else:
                time.sleep(POLL_SECONDS)
        except KeyboardInterrupt:
            break
        except Exception as exc:
            print(f"worker loop warning: {type(exc).__name__}")
            time.sleep(POLL_SECONDS)


if __name__ == "__main__":
    main()
