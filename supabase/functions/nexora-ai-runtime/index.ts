import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { authorizeCapability, isCapability, sanitizeInput } from "./policy.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const PRIVATE_RUNTIME_URL = Deno.env.get("NEXORA_PRIVATE_RUNTIME_URL") ?? "";
const PRIVATE_RUNTIME_TOKEN = Deno.env.get("NEXORA_PRIVATE_RUNTIME_TOKEN") ?? "";
const ORIGIN = "https://nexora-dz-2026.github.io";
const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, content-type, apikey, x-client-request-id",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Cache-Control": "no-store",
};

function json(body: Record<string, unknown>, status = 200) {
  return Response.json(body, { status, headers: cors });
}

async function getAuthenticatedUser(auth: string): Promise<{ id: string } | null> {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: auth },
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) return null;
  const user = await response.json().catch(() => null);
  return typeof user?.id === "string" ? { id: user.id } : null;
}

async function isConfiguredOwner(userId: string): Promise<boolean> {
  const url = new URL(`${SUPABASE_URL}/rest/v1/nexora_delivery_owner`);
  url.searchParams.set("select", "owner_user_id");
  url.searchParams.set("singleton_id", "eq.true");
  url.searchParams.set("limit", "1");
  const response = await fetch(url, {
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    },
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error("OWNER_LOOKUP_FAILED");
  const rows = await response.json().catch(() => null);
  return Array.isArray(rows) && rows.length === 1 && rows[0]?.owner_user_id === userId;
}

async function findEnabledModel(capability: string) {
  const url = new URL(`${SUPABASE_URL}/rest/v1/nexora_ai_model_registry`);
  url.searchParams.set("select", "model_key,model_version,capabilities,source_kind,deployment_state");
  url.searchParams.set("deployment_state", "eq.enabled");
  url.searchParams.set("capabilities", `cs.{${capability}}`);
  url.searchParams.set("source_kind", "in.(nexora_trained,nexora_adapted,open_weight_hosted)");
  url.searchParams.set("limit", "1");
  const response = await fetch(url, {
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
    },
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error("REGISTRY_LOOKUP_FAILED");
  const rows = await response.json().catch(() => null);
  return Array.isArray(rows) && rows.length ? rows[0] : null;
}

function validateChatInput(input: Record<string, unknown>) {
  const messages = input.messages;
  if (!Array.isArray(messages) || messages.length < 1 || messages.length > 12) return null;
  const clean = messages.map((message) => ({
    role: message?.role,
    content: typeof message?.content === "string" ? message.content.trim() : "",
  }));
  if (clean.some((message) =>
    !["user", "assistant"].includes(message.role) ||
    !message.content ||
    message.content.length > 4_000
  )) return null;
  if (clean[clean.length - 1].role !== "user") return null;
  if (clean.reduce((sum, message) => sum + message.content.length, 0) > 12_000) return null;
  return clean;
}

async function reserveChatQuota(userId: string) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/rpc/nexora_reserve_ai_chat`, {
    method: "POST",
    headers: {
      apikey: SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ p_user_id: userId }),
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) throw new Error("QUOTA_SERVICE");
  const rows = await response.json();
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row || typeof row.allowed !== "boolean") throw new Error("QUOTA_RESPONSE");
  return row as { allowed: boolean; minute_count: number; day_count: number };
}

function privateChatEndpoint(): URL | null {
  try {
    const base = new URL(PRIVATE_RUNTIME_URL);
    if (base.protocol !== "https:" || base.username || base.password || base.search || base.hash) return null;
    return new URL("/v1/chat/completions", base);
  } catch {
    return null;
  }
}

async function runPrivateChat(model: { model_key: string; model_version: string }, messages: Array<{role: string; content: string}>) {
  const endpoint = privateChatEndpoint();
  if (!endpoint || !PRIVATE_RUNTIME_TOKEN) throw new Error("PRIVATE_RUNTIME_NOT_CONFIGURED");
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${PRIVATE_RUNTIME_TOKEN}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: model.model_key,
      messages: [
        { role: "system", content: "أنت NEXORA AI، مساعد منصة NEXORA. أجب بلغة المستخدم، وافهم العربية والدارجة الجزائرية والفرنسية والإنجليزية. لا تدّع تنفيذ إجراءات لم تنفذها، ولا تطلب كلمات المرور أو رموز التحقق أو بيانات الدفع، ولا تكشف بيانات مستخدمين آخرين." },
        ...messages,
      ],
      temperature: 0.6,
      max_tokens: 800,
    }),
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error("PRIVATE_RUNTIME_FAILED");
  const result = await response.json().catch(() => null);
  const reply = result?.choices?.[0]?.message?.content;
  if (typeof reply !== "string" || !reply.trim()) throw new Error("PRIVATE_RUNTIME_EMPTY");
  return reply.trim();
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  const origin = req.headers.get("origin");
  if (origin && origin !== ORIGIN) return json({ error: "origin_not_allowed" }, 403);
  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > 8_000) return json({ error: "request_too_large" }, 413);

  const auth = req.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ") || !SUPABASE_URL || !SUPABASE_ANON_KEY) return json({ error: "unauthorized" }, 401);

  let user: { id: string } | null;
  try {
    user = await getAuthenticatedUser(auth);
  } catch {
    return json({ error: "auth_service_unavailable" }, 503);
  }
  if (!user) return json({ error: "unauthorized" }, 401);

  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (new TextEncoder().encode(raw).byteLength > 8_000) return json({ error: "request_too_large" }, 413);
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return json({ error: "invalid_json_body" }, 400);
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  if (!isCapability(body.capability)) return json({ error: "unsupported_capability" }, 400);
  const input = sanitizeInput(body.input);
  if (!input) return json({ error: "invalid_or_oversized_input" }, 400);
  if (!SUPABASE_SERVICE_ROLE_KEY) return json({ error: "server_configuration_unavailable" }, 503);

  if (body.capability === "video.generate") {
    let owner = false;
    try {
      owner = await isConfiguredOwner(user.id);
    } catch {
      return json({ error: "owner_verification_unavailable" }, 503);
    }
    if (!authorizeCapability(body.capability, owner)) return json({ error: "owner_only_capability" }, 403);
  }

  let model;
  try {
    model = await findEnabledModel(body.capability);
  } catch {
    return json({ error: "registry_unavailable" }, 503);
  }
  if (!model) return json({ error: "no_enabled_nexora_model_for_capability" }, 503);

  if (body.capability !== "chat.generate") {
    return json({ error: "capability_adapter_not_implemented" }, 503);
  }
  const messages = validateChatInput(input);
  if (!messages) return json({ error: "invalid_chat_messages" }, 400);
  if (!privateChatEndpoint() || !PRIVATE_RUNTIME_TOKEN) return json({ error: "private_nexora_runtime_not_configured" }, 503);

  let quota;
  try {
    quota = await reserveChatQuota(user.id);
  } catch {
    return json({ error: "ai_quota_service_unavailable" }, 503);
  }
  if (!quota.allowed) {
    const retryAfter = quota.day_count > 100 ? "86400" : "60";
    return new Response(JSON.stringify({ error: "ai_rate_limit_exceeded", retry_after_seconds: Number(retryAfter) }), {
      status: 429,
      headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Retry-After": retryAfter },
    });
  }

  try {
    const reply = await runPrivateChat(model, messages);
    return json({
      contract_version: "1",
      status: "succeeded",
      capability: "chat.generate",
      model: { id: model.model_key, version: model.model_version },
      output: { text: reply },
    });
  } catch (error) {
    const code = error instanceof Error ? error.message : "PRIVATE_RUNTIME_FAILED";
    if (code === "PRIVATE_RUNTIME_NOT_CONFIGURED") return json({ error: "private_nexora_runtime_not_configured" }, 503);
    if (code === "PRIVATE_RUNTIME_EMPTY") return json({ error: "generation_failed" }, 502);
    return json({ error: "private_nexora_runtime_unavailable" }, 502);
  }
});
