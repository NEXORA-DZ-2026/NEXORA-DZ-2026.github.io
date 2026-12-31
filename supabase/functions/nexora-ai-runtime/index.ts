import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { authorizeCapability, isCapability, sanitizeInput } from "./policy.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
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
  // External providers are intentionally excluded from this independent runtime.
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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const origin = req.headers.get("origin");
  if (origin && origin !== ORIGIN) return json({ error: "origin_not_allowed" }, 403);

  const contentLength = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > 8_000) {
    return json({ error: "request_too_large" }, 413);
  }

  const auth = req.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ") || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return json({ error: "unauthorized" }, 401);
  }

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
    if (new TextEncoder().encode(raw).byteLength > 8_000) {
      return json({ error: "request_too_large" }, 413);
    }
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return json({ error: "invalid_json_body" }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  if (!isCapability(body.capability)) return json({ error: "unsupported_capability" }, 400);
  const input = sanitizeInput(body.input);
  if (!input) return json({ error: "invalid_or_oversized_input" }, 400);

  if (!SUPABASE_SERVICE_ROLE_KEY) return json({ error: "server_configuration_unavailable" }, 503);

  if (body.capability === "video.generate") {
    let owner: boolean;
    try {
      owner = await isConfiguredOwner(user.id);
    } catch {
      return json({ error: "owner_verification_unavailable" }, 503);
    }
    if (!authorizeCapability(body.capability, owner)) {
      return json({ error: "owner_only_capability" }, 403);
    }
  }

  let model;
  try {
    model = await findEnabledModel(body.capability);
  } catch {
    return json({ error: "registry_unavailable" }, 503);
  }
  if (!model) return json({ error: "no_enabled_nexora_model_for_capability" }, 503);

  // No fake queueing and no external fallback. The private adapter protocol,
  // worker, quotas, and idempotent job lifecycle must pass integration tests
  // before this gateway can dispatch any generation request.
  if (!Deno.env.get("NEXORA_PRIVATE_RUNTIME_URL") || !Deno.env.get("NEXORA_PRIVATE_RUNTIME_TOKEN")) {
    return json({ error: "private_nexora_runtime_not_configured" }, 503);
  }
  return json({ error: "runtime_adapter_not_implemented" }, 503);
});
