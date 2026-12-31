import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { authorizeCapability, isCapability, sanitizeMetadata } from "./policy.ts";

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

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const origin = req.headers.get("origin");
  if (origin && origin !== ORIGIN) return json({ error: "origin_not_allowed" }, 403);

  const length = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(length) && length > 8_000) return json({ error: "request_too_large" }, 413);

  const auth = req.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ") || !SUPABASE_URL || !SUPABASE_ANON_KEY) {
    return json({ error: "unauthorized" }, 401);
  }

  let userResponse: Response;
  try {
    userResponse = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: auth },
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    return json({ error: "auth_service_unavailable" }, 503);
  }
  if (!userResponse.ok) return json({ error: "unauthorized" }, 401);
  const user = await userResponse.json().catch(() => null);
  if (!user?.id || typeof user.id !== "string") return json({ error: "unauthorized" }, 401);

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return json({ error: "invalid_json_body" }, 400);
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  if (!isCapability(body.capability)) return json({ error: "unsupported_capability" }, 400);
  if (!authorizeCapability(user.id, body.capability)) {
    return json({ error: "owner_only_capability" }, 403);
  }

  const metadata = sanitizeMetadata(body.metadata ?? {});
  if (!metadata) return json({ error: "invalid_or_oversized_metadata" }, 400);

  if (!SUPABASE_SERVICE_ROLE_KEY) return json({ error: "registry_service_unavailable" }, 503);

  // Registry lookup is server-side only. Clients cannot choose a model or runtime URL.
  const registryUrl = new URL(`${SUPABASE_URL}/rest/v1/nexora_ai_model_registry`);
  registryUrl.searchParams.set("select", "model_key,model_version,capabilities,source_kind,deployment_state");
  registryUrl.searchParams.set("deployment_state", "eq.enabled");
  registryUrl.searchParams.set("capabilities", `cs.{${body.capability}}`);
  registryUrl.searchParams.set("limit", "1");

  let registryResponse: Response;
  try {
    registryResponse = await fetch(registryUrl, {
      headers: {
        apikey: SUPABASE_SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
      },
      signal: AbortSignal.timeout(8_000),
    });
  } catch {
    return json({ error: "registry_unavailable" }, 503);
  }
  if (!registryResponse.ok) return json({ error: "registry_unavailable" }, 503);
  const models = await registryResponse.json().catch(() => null);
  if (!Array.isArray(models) || models.length === 0) {
    return json({ error: "no_enabled_model_for_capability" }, 503);
  }

  // Deliberately fail closed: this scaffold does not create fake jobs or call an
  // external provider. A private NEXORA inference adapter must be implemented,
  // reviewed, and configured before this endpoint can enqueue work.
  if (!Deno.env.get("NEXORA_PRIVATE_RUNTIME_URL") || !Deno.env.get("NEXORA_PRIVATE_RUNTIME_TOKEN")) {
    return json({ error: "private_nexora_runtime_not_configured" }, 503);
  }
  return json({ error: "runtime_adapter_not_implemented" }, 503);
});
