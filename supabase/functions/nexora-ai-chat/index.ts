import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const LEGACY_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const SECRET_KEYS_RAW = Deno.env.get("SUPABASE_SECRET_KEYS") ?? "";
let namedSecretKey = "";
try {
  const parsed = JSON.parse(SECRET_KEYS_RAW);
  if (parsed && typeof parsed.default === "string") namedSecretKey = parsed.default;
} catch {
  console.error("SUPABASE_SECRET_KEYS is present but could not be parsed");
}
const ADMIN_API_KEY = namedSecretKey || LEGACY_SERVICE_ROLE_KEY;
const USES_NEW_SECRET_KEY = Boolean(namedSecretKey);
const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY") ?? "";
const OPENAI_MODEL = Deno.env.get("OPENAI_MODEL") ?? "gpt-4o-mini";
const OWNER_ID = "3ec455f7-810c-42db-a51c-534393ba2856";
const ORIGIN = "https://nexora-dz-2026.github.io";
const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, content-type, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Expose-Headers": "Retry-After",
  "Vary": "Origin",
};

async function reserveChatQuota(userId: string) {
  const headers: Record<string, string> = {
    apikey: ADMIN_API_KEY,
    "Content-Type": "application/json",
  };
  // New sb_secret_* keys must be sent on apikey only. Legacy service_role JWT
  // keys continue to use the Authorization bearer header.
  if (!USES_NEW_SECRET_KEY) headers.Authorization = `Bearer ${ADMIN_API_KEY}`;

  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/nexora_reserve_ai_chat`, {
    method: "POST",
    headers,
    body: JSON.stringify({ p_user_id: userId }),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    const detail = (await response.text().catch(() => "")).slice(0, 300);
    console.error("AI quota RPC failed", { status: response.status, detail });
    throw new Error("QUOTA_SERVICE");
  }
  const rows = await response.json();
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row || typeof row.allowed !== "boolean") throw new Error("QUOTA_RESPONSE");
  return row as { allowed: boolean; minute_count: number; day_count: number };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return Response.json({ error: "method_not_allowed" }, { status: 405, headers: cors });
  const origin = req.headers.get("origin");
  if (origin && origin !== ORIGIN) return Response.json({ error: "origin_not_allowed" }, { status: 403, headers: cors });

  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > 20_000) {
    return Response.json({ error: "request_too_large" }, { status: 413, headers: cors });
  }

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
  if (user.id !== OWNER_ID && user.app_metadata?.nexora_verified === false) {
    return Response.json({ error: "account_verification_required" }, { status: 403, headers: cors });
  }
  if (!ADMIN_API_KEY) {
    return Response.json({ error: "quota_service_not_configured" }, { status: 503, headers: cors });
  }
  if (!OPENAI_API_KEY) {
    return Response.json({ error: "ai_provider_not_configured" }, { status: 503, headers: cors });
  }

  let body: { messages?: Array<{ role: string; content: string }> };
  try { body = await req.json(); } catch { return Response.json({ error: "invalid_json" }, { status: 400, headers: cors }); }
  if (!Array.isArray(body.messages) || body.messages.length < 1 || body.messages.length > 12) {
    return Response.json({ error: "invalid_messages" }, { status: 400, headers: cors });
  }
  const messages = body.messages.map((m) => ({
    role: m?.role,
    content: typeof m?.content === "string" ? m.content.trim() : "",
  }));
  if (messages.some((m) => !["user", "assistant"].includes(m.role) || !m.content || m.content.length > 4000)) {
    return Response.json({ error: "invalid_message" }, { status: 400, headers: cors });
  }
  if (messages[messages.length - 1].role !== "user") {
    return Response.json({ error: "last_message_must_be_user" }, { status: 400, headers: cors });
  }
  const totalChars = messages.reduce((sum, message) => sum + message.content.length, 0);
  if (totalChars > 12_000) {
    return Response.json({ error: "conversation_too_long" }, { status: 413, headers: cors });
  }

  let quota: { allowed: boolean; minute_count: number; day_count: number };
  try {
    quota = await reserveChatQuota(user.id);
  } catch {
    return Response.json({ error: "ai_quota_service_unavailable" }, { status: 503, headers: cors });
  }
  if (!quota.allowed) {
    const retryAfter = quota.day_count > 100 ? "86400" : "60";
    return new Response(JSON.stringify({ error: "ai_rate_limit_exceeded", retry_after_seconds: Number(retryAfter) }), {
      status: 429,
      headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", "Retry-After": retryAfter },
    });
  }

  let upstream: Response;
  try {
    upstream = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${OPENAI_API_KEY}`, "Content-Type": "application/json" },
      signal: AbortSignal.timeout(45_000),
      body: JSON.stringify({
        model: OPENAI_MODEL,
        temperature: 0.6,
        max_tokens: 800,
        messages: [
          { role: "system", content: "أنت NEXORA AI، مساعد شخصي مفيد ومحترم لمستخدمي منصة NEXORA. أجب بلغة المستخدم، وافهم العربية والدارجة الجزائرية والفرنسية والإنجليزية. ساعد في الكتابة والترجمة والتعلم والأفكار وشرح استخدام المنصة. لا تدّع تنفيذ إجراءات داخل الحساب أو المنصة، ولا تطلب كلمات المرور أو رموز التحقق أو معلومات الدفع. لا تكشف بيانات مستخدمين آخرين. اذكر حدود معرفتك بوضوح." },
          ...messages,
        ],
      }),
    });
  } catch {
    return Response.json({ error: "ai_provider_unavailable" }, { status: 502, headers: cors });
  }
  if (!upstream.ok) {
    return Response.json({ error: "ai_provider_error" }, { status: upstream.status === 429 ? 429 : 502, headers: cors });
  }
  const result = await upstream.json().catch(() => null);
  const reply = result?.choices?.[0]?.message?.content;
  if (typeof reply !== "string" || !reply.trim()) {
    return Response.json({ error: "empty_ai_response" }, { status: 502, headers: cors });
  }
  return Response.json({ reply: reply.trim() }, { headers: { ...cors, "Cache-Control": "no-store" } });
});
