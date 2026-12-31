import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY") ?? "";
const OWNER_ID = "3ec455f7-810c-42db-a51c-534393ba2856";
const ORIGIN = "https://nexora-dz-2026.github.io";
const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, content-type, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

async function quotaCall(name: string, body: Record<string, unknown>) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) throw new Error("QUOTA");
  return await response.json();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return Response.json({ error: "method_not_allowed" }, { status: 405, headers: cors });
  const origin = req.headers.get("origin");
  if (origin && origin !== ORIGIN) return Response.json({ error: "origin_not_allowed" }, { status: 403, headers: cors });

  const auth = req.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ") || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return Response.json({ error: "unauthorized" }, { status: 401, headers: cors });
  }
  const userCheck = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: auth },
  });
  if (!userCheck.ok) return Response.json({ error: "unauthorized" }, { status: 401, headers: cors });
  const user = await userCheck.json().catch(() => null);
  if (!user?.id) return Response.json({ error: "unauthorized" }, { status: 401, headers: cors });

  if (!OPENAI_API_KEY) return Response.json({ error: "image_provider_not_configured" }, { status: 503, headers: cors });
  if (!SUPABASE_SERVICE_ROLE_KEY) return Response.json({ error: "quota_service_not_configured" }, { status: 503, headers: cors });

  let body: { prompt?: string; image_base64?: string; image_mime_type?: string };
  try { body = await req.json(); } catch { return Response.json({ error: "invalid_json" }, { status: 400, headers: cors }); }
  const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
  if (!prompt || prompt.length > 1800) return Response.json({ error: "invalid_prompt" }, { status: 400, headers: cors });

  const imageBase64 = typeof body.image_base64 === "string" ? body.image_base64 : "";
  const mime = typeof body.image_mime_type === "string" ? body.image_mime_type : "image/png";
  const allowedMimes = ["image/png", "image/jpeg", "image/webp"];
  if (imageBase64 && !allowedMimes.includes(mime)) return Response.json({ error: "unsupported_image_type" }, { status: 415, headers: cors });
  if (imageBase64.length > 12_000_000) return Response.json({ error: "image_too_large" }, { status: 413, headers: cors });

  let reserved = false;
  try {
    const reservation = await quotaCall("nexora_reserve_ai_image", { p_user_id: user.id });
    if (!reservation?.allowed) {
      return new Response(JSON.stringify({ error: "daily_image_limit", remaining: 0 }), {
        status: 429, headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
      });
    }
    reserved = user.id !== OWNER_ID;
    let upstream: Response;
    if (imageBase64) {
      const bytes = Uint8Array.from(atob(imageBase64), (c) => c.charCodeAt(0));
      const form = new FormData();
      form.append("model", "gpt-image-1");
      form.append("prompt", prompt);
      form.append("size", "1024x1024");
      form.append("quality", "medium");
      form.append("image", new Blob([bytes], { type: mime }), mime === "image/jpeg" ? "source.jpg" : mime === "image/webp" ? "source.webp" : "source.png");
      upstream = await fetch("https://api.openai.com/v1/images/edits", {
        method: "POST", headers: { Authorization: `Bearer ${OPENAI_API_KEY}` }, body: form,
      });
    } else {
      upstream = await fetch("https://api.openai.com/v1/images/generations", {
        method: "POST",
        headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
        body: JSON.stringify({ model: "gpt-image-1", prompt, size: "1024x1024", quality: "medium" }),
      });
    }
    if (!upstream.ok) {
      if (reserved) await quotaCall("nexora_finish_ai_image", { p_user_id: user.id, p_success: false }).catch(() => null);
      const status = upstream.status === 429 ? 429 : 502;
      return Response.json({ error: "image_provider_error" }, { status, headers: cors });
    }
    const result = await upstream.json().catch(() => null);
    const image = result?.data?.[0]?.b64_json;
    if (typeof image !== "string" || !image.length) {
      if (reserved) await quotaCall("nexora_finish_ai_image", { p_user_id: user.id, p_success: false }).catch(() => null);
      return Response.json({ error: "empty_image_result" }, { status: 502, headers: cors });
    }
    const usage = reserved
      ? await quotaCall("nexora_finish_ai_image", { p_user_id: user.id, p_success: true }).catch(() => null)
      : { owner: true, remaining: null };
    return Response.json({
      image_data_url: `data:image/png;base64,${image}`,
      owner: user.id === OWNER_ID,
      remaining: usage?.remaining ?? null,
    }, { headers: { ...cors, "Cache-Control": "no-store" } });
  } catch {
    if (reserved) await quotaCall("nexora_finish_ai_image", { p_user_id: user.id, p_success: false }).catch(() => null);
    return Response.json({ error: "image_service_unavailable" }, { status: 503, headers: cors });
  }
});
