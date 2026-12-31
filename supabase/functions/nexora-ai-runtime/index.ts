import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { authorizeCapability, authorizeVerifiedAccess, isCapability, readBoundedText, resolvePrivateChatEndpoint, sanitizeInput, validateChatMessages } from "./policy.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const PRIVATE_RUNTIME_URL = Deno.env.get("NEXORA_PRIVATE_RUNTIME_URL") ?? "";
const PRIVATE_RUNTIME_TOKEN = Deno.env.get("NEXORA_PRIVATE_RUNTIME_TOKEN") ?? "";
// Configure the canonical browser origin per deployment. Keep the current production
// origin as the safe default until a replacement domain is verified and approved.
const configuredOrigin = Deno.env.get("NEXORA_PRIMARY_ORIGIN") ?? "https://nexora-dz-2026.github.io";
let ORIGIN = "https://nexora-dz-2026.github.io";
try {
  const parsedOrigin = new URL(configuredOrigin);
  if (parsedOrigin.protocol === "https:" && parsedOrigin.origin === configuredOrigin && !parsedOrigin.username && !parsedOrigin.password) {
    ORIGIN = parsedOrigin.origin;
  }
} catch {
  // Invalid deployment configuration must not broaden CORS access.
}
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

async function getAuthenticatedUser(auth: string): Promise<{ id: string; verified: boolean } | null> {
  const response = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: SUPABASE_ANON_KEY, Authorization: auth },
    signal: AbortSignal.timeout(8_000),
  });
  if (!response.ok) return null;
  const user = await response.json().catch(() => null);
  return typeof user?.id === "string" ? { id: user.id, verified: user.app_metadata?.nexora_verified === true } : null;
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

async function runPrivateChat(model: { model_key: string; model_version: string }, messages: Array<{role: string; content: string}>) {
  const endpoint = resolvePrivateChatEndpoint(PRIVATE_RUNTIME_URL);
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
    const raw = await readBoundedText(req, 8_000);
    if (raw === null) return json({ error: "request_too_large" }, 413);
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

  // Resolve owner status when needed. Unverified accounts are denied unless the
  // trusted server-side owner record confirms that this is the platform owner.
  let owner = false;
  if (!user.verified || body.capability === "video.generate") {
    try {
      owner = await isConfiguredOwner(user.id);
    } catch {
      return json({ error: "owner_verification_unavailable" }, 503);
    }
  }
  if (!authorizeVerifiedAccess(user.verified, owner)) {
    return json({ error: "account_verification_required" }, 403);
  }
  if (!authorizeCapability(body.capability, owner)) {
    return json({ error: "owner_only_capability" }, 403);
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
  const messages = validateChatMessages(input);
  if (!messages) return json({ error: "invalid_chat_messages" }, 400);
  if (!resolvePrivateChatEndpoint(PRIVATE_RUNTIME_URL) || !PRIVATE_RUNTIME_TOKEN) return json({ error: "private_nexora_runtime_not_configured" }, 503);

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
