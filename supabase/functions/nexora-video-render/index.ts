import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = (Deno.env.get("SUPABASE_URL") ?? "").replace(/\/$/, "");
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const RENDER_ENABLED = Deno.env.get("NEXORA_VIDEO_RENDER_ENABLED") === "true";
const WORKER_READY = Deno.env.get("NEXORA_VIDEO_WORKER_READY") === "true";
const QUOTAS_READY = Deno.env.get("NEXORA_VIDEO_QUOTAS_READY") === "true";
const MODEL_ID = Deno.env.get("NEXORA_VIDEO_MODEL_ID") ?? "zai-org/CogVideoX-2b";
const OWNER_ID = "3ec455f7-810c-42db-a51c-534393ba2856";
const ORIGIN = "https://nexora-dz-2026.github.io";
const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { ...cors, "Cache-Control": "no-store" } });

function dbHeaders(prefer?: string) {
  return {
    apikey: SUPABASE_SERVICE_ROLE_KEY,
    Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    "Content-Type": "application/json",
    ...(prefer ? { Prefer: prefer } : {}),
  };
}

async function db(path: string, init: RequestInit = {}) {
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
    ...init,
    headers: { ...dbHeaders(), ...(init.headers as Record<string, string> | undefined) },
  });
}

async function authenticate(req: Request) {
  const authorization = req.headers.get("authorization") ?? "";
  if (!authorization.startsWith("Bearer ") || !SUPABASE_URL || !SUPABASE_ANON_KEY) return null;
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: authorization },
  });
  if (!response.ok) return null;
  const user = await response.json().catch(() => null);
  if (!user?.id) return null;
  if (user.id !== OWNER_ID && user.app_metadata?.nexora_verified === false) return null;
  return user;
}

async function getOwnedJob(userId: string, jobId: string) {
  const response = await db(
    `nexora_ai_video_render_jobs?id=eq.${encodeURIComponent(jobId)}&owner_id=eq.${encodeURIComponent(userId)}&select=*&limit=1`,
  );
  if (!response.ok) throw new Error("job_lookup_failed");
  const rows = await response.json();
  return Array.isArray(rows) ? rows[0] ?? null : null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const origin = req.headers.get("origin");
  if (origin && origin !== ORIGIN) return json({ error: "origin_not_allowed" }, 403);

  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > 24_000) return json({ error: "request_too_large" }, 413);
  if (!SUPABASE_SERVICE_ROLE_KEY) return json({ error: "service_not_configured" }, 503);

  const user = await authenticate(req);
  if (!user) return json({ error: "unauthorized_or_verification_required" }, 401);

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }
  const action = typeof body.action === "string" ? body.action : "";

  if (action === "capabilities") {
    return json({
      engine: "NEXORA Video Engine",
      render_enabled: RENDER_ENABLED && WORKER_READY && QUOTAS_READY,
      quota_ready: QUOTAS_READY,
      worker_ready: WORKER_READY,
      model: MODEL_ID,
      model_status: RENDER_ENABLED && WORKER_READY && QUOTAS_READY ? "enabled" : "not_connected",
      task: "text_to_video",
      max_clip_seconds: 6,
      prompt_language: "English",
      image_to_video: false,
      audio_generation: false,
      paid_provider: false,
    });
  }

  if (action === "list") {
    const response = await db(
      `nexora_ai_video_render_jobs?owner_id=eq.${encodeURIComponent(user.id)}&select=id,project_id,prompt,target_platform,aspect_ratio,requested_duration_seconds,model_key,status,progress,output_object_path,error_code,error_message,created_at,updated_at,finished_at&order=created_at.desc&limit=25`,
    );
    if (!response.ok) return json({ error: "job_list_unavailable" }, 503);
    return json({ jobs: await response.json() });
  }

  if (action === "status") {
    const jobId = typeof body.job_id === "string" ? body.job_id : "";
    if (!jobId || jobId.length > 64) return json({ error: "invalid_job_id" }, 400);
    const job = await getOwnedJob(user.id, jobId);
    if (!job) return json({ error: "job_not_found" }, 404);
    const eventsResponse = await db(
      `nexora_ai_video_render_job_events?job_id=eq.${encodeURIComponent(jobId)}&owner_id=eq.${encodeURIComponent(user.id)}&select=id,event_type,status,progress,message,created_at&order=created_at.asc&limit=100`,
    );
    if (!eventsResponse.ok) return json({ error: "job_events_unavailable" }, 503);
    return json({ job, events: await eventsResponse.json() });
  }

  if (action === "cancel") {
    const jobId = typeof body.job_id === "string" ? body.job_id : "";
    if (!jobId || jobId.length > 64) return json({ error: "invalid_job_id" }, 400);
    const job = await getOwnedJob(user.id, jobId);
    if (!job) return json({ error: "job_not_found" }, 404);
    if (["completed", "failed", "cancelled"].includes(job.status)) {
      return json({ error: "job_already_finished", status: job.status }, 409);
    }
    const update = job.status === "queued"
      ? { status: "cancelled" }
      : { cancel_requested: true };
    const response = await db(
      `nexora_ai_video_render_jobs?id=eq.${encodeURIComponent(jobId)}&owner_id=eq.${encodeURIComponent(user.id)}`,
      { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify(update) },
    );
    if (!response.ok) return json({ error: "job_cancel_failed" }, 503);
    const rows = await response.json();
    return json({ job: rows[0] ?? null });
  }

  if (action === "create") {
    if (!RENDER_ENABLED || !WORKER_READY || !QUOTAS_READY) {
      return json({ error: "render_worker_unavailable", message: "NEXORA Video Engine is not fully enabled (GPU worker and quotas must both be verified); no render request was queued." }, 503);
    }
    const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
    const projectId = typeof body.project_id === "string" ? body.project_id : null;
    const idempotencyKey = typeof body.idempotency_key === "string" ? body.idempotency_key : "";
    const duration = Number(body.requested_duration_seconds ?? 6);
    const aspect = typeof body.aspect_ratio === "string" ? body.aspect_ratio : "9:16";
    const platform = typeof body.target_platform === "string" ? body.target_platform : "all";
    if (!prompt || prompt.length > 12000) return json({ error: "invalid_prompt" }, 400);
    if (/[\u0600-\u06FF]/.test(prompt)) return json({ error: "english_prompt_required" }, 422);
    if (idempotencyKey.length < 8 || idempotencyKey.length > 128) return json({ error: "invalid_idempotency_key" }, 400);
    if (!Number.isInteger(duration) || duration < 1 || duration > 6) return json({ error: "model_duration_limit", max_clip_seconds: 6 }, 422);
    if (!["9:16", "16:9", "1:1", "4:5"].includes(aspect)) return json({ error: "invalid_aspect_ratio" }, 400);
    if (!platform || platform.length > 80) return json({ error: "invalid_target_platform" }, 400);
    if (Array.isArray(body.input_media_paths) && body.input_media_paths.length > 0) {
      return json({ error: "image_to_video_not_supported" }, 422);
    }

    if (projectId) {
      const projectResponse = await db(
        `nexora_ai_video_projects?id=eq.${encodeURIComponent(projectId)}&owner_id=eq.${encodeURIComponent(user.id)}&select=id&limit=1`,
      );
      if (!projectResponse.ok) return json({ error: "project_validation_failed" }, 503);
      const projects = await projectResponse.json();
      if (!Array.isArray(projects) || projects.length !== 1) return json({ error: "project_not_found" }, 404);
    }

    const existingResponse = await db(
      `nexora_ai_video_render_jobs?owner_id=eq.${encodeURIComponent(user.id)}&idempotency_key=eq.${encodeURIComponent(idempotencyKey)}&select=*&limit=1`,
    );
    if (!existingResponse.ok) return json({ error: "idempotency_check_failed" }, 503);
    const existing = await existingResponse.json();
    if (Array.isArray(existing) && existing[0]) return json({ job: existing[0], reused: true });

    const payload = {
      owner_id: user.id,
      project_id: projectId,
      idempotency_key: idempotencyKey,
      prompt,
      input_media_paths: [],
      target_platform: platform,
      aspect_ratio: aspect,
      requested_duration_seconds: duration,
      model_key: "cogvideox-2b",
      request_metadata: { prompt_language: "en", seed: 42 },
    };
    const response = await db("nexora_ai_video_render_jobs", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify(payload),
    });
    if (response.status === 409) {
      const duplicate = await getOwnedJobByKey(user.id, idempotencyKey);
      if (duplicate) return json({ job: duplicate, reused: true });
    }
    if (!response.ok) return json({ error: "render_job_create_failed" }, 503);
    const rows = await response.json();
    return json({ job: rows[0] ?? null, reused: false }, 201);
  }

  return json({ error: "unsupported_action" }, 400);
});

async function getOwnedJobByKey(userId: string, key: string) {
  const response = await db(
    `nexora_ai_video_render_jobs?owner_id=eq.${encodeURIComponent(userId)}&idempotency_key=eq.${encodeURIComponent(key)}&select=*&limit=1`,
  );
  if (!response.ok) return null;
  const rows = await response.json();
  return Array.isArray(rows) ? rows[0] ?? null : null;
}
