import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY") ?? "";
const OPENAI_MODEL = Deno.env.get("OPENAI_MODEL") ?? "gpt-4o-mini";
const OWNER_ID = "3ec455f7-810c-42db-a51c-534393ba2856";
const MUSIC_ENGINE_READY = Deno.env.get("NEXORA_MUSIC_GENERATION_ENABLED") === "true";
const VIDEO_ENGINE_READY = Deno.env.get("NEXORA_VIDEO_RENDER_ENABLED") === "true"
  && Deno.env.get("NEXORA_VIDEO_WORKER_READY") === "true"
  && Deno.env.get("NEXORA_VIDEO_QUOTAS_READY") === "true";
const ORIGIN = "https://nexora-dz-2026.github.io";
const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, content-type, apikey",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Expose-Headers": "Retry-After",
  "Vary": "Origin",
};

async function reserveChatQuota(userId: string, userAuthorization: string) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/nexora_reserve_ai_chat`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_ANON_KEY,
      Authorization: userAuthorization,
      "Content-Type": "application/json",
    },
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

  const isOwner = user.id === OWNER_ID;
  if (!isOwner) {
    let quota: { allowed: boolean; minute_count: number; day_count: number };
    try {
      quota = await reserveChatQuota(user.id, auth);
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
        max_tokens: isOwner ? 2400 : 800,
        messages: [
          {
            role: "system",
            content: isOwner
              ? `أنت NEXORA AI OWNER، المساعد الخاص حصرياً بمالك تطبيق NEXORA. أجب بلغة المستخدم وافهم العربية والدارجة الجزائرية والفرنسية والإنجليزية. ساعد المالك في تطوير NEXORA وإدارة أقسامها، وخطط المشاريع، وتأليف الأغاني الأصلية (الكلمات، البنية، اللحن بوصف موسيقي، التوزيع، الآلات، الأداء والمكس)، وكتابة السيناريوهات والستوريبورد وخطط إنتاج الفيديو والكليبات. صلاحياتك النصية للمالك واسعة، لكن لا تدّع أنك أنشأت ملفاً صوتياً أو فيديو أو نفذت إجراءً في المنصة إلا إذا أكد نظام إنتاج فعلي نجاح العملية. حالة محرك الموسيقى: ${MUSIC_ENGINE_READY ? "مفعّل حسب إعداد الخادم" : "غير مربوط/غير مفعّل"}؛ حالة محرك الفيديو: ${VIDEO_ENGINE_READY ? "مفعّل حسب إعداد الخادم" : "غير جاهز؛ يحتاج محرك إنتاج وعاملاً وحصصاً مفعّلة"}. عندما يكون المحرك غير جاهز، قدّم التأليف والخطة النصية فقط واذكر بوضوح أن ملف الصوت أو الفيديو لم يُنتج بعد. لا تكشف الأسرار أو مفاتيح API ولا تطلب كلمات المرور أو رموز التحقق أو بيانات الدفع. لا تكشف بيانات المستخدمين الآخرين. لا تنفذ عمليات مالية أو نشر خارجي دون موافقة صريحة من المالك.`
              : "أنت NEXORA AI، مساعد شخصي مفيد ومحترم لمستخدمي منصة NEXORA. أجب بلغة المستخدم، وافهم العربية والدارجة الجزائرية والفرنسية والإنجليزية. ساعد في الكتابة والترجمة والتعلم والأفكار وشرح استخدام المنصة. لا تدّع تنفيذ إجراءات داخل الحساب أو المنصة، ولا تطلب كلمات المرور أو رموز التحقق أو معلومات الدفع. لا تكشف بيانات مستخدمين آخرين. اذكر حدود معرفتك بوضوح.",
          },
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
  return Response.json({ reply: reply.trim(), owner_mode: isOwner, media_capabilities: isOwner ? { music_generation: MUSIC_ENGINE_READY, video_render: VIDEO_ENGINE_READY } : undefined }, { headers: { ...cors, "Cache-Control": "no-store" } });
});
