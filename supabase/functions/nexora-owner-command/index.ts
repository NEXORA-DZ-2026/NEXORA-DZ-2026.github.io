import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const ORIGIN = "https://nexora-dz-2026.github.io";
const cors = {
  "Access-Control-Allow-Origin": ORIGIN,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const reply = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json; charset=utf-8" } });

function normalize(value: string) {
  return value.toLowerCase().normalize("NFKC")
    .replace(/[أإآ]/g, "ا").replace(/ى/g, "ي")
    .replace(/[ًٌٍَُِّْـ]/g, "").replace(/[؟?!.,،]/g, " ")
    .replace(/\s+/g, " ").trim();
}

function resolveCommand(raw: string) {
  const q = normalize(raw);
  const asksCount = /كم|عدد|احصاء|احصائيات|count|how many|total/.test(q);
  const asksList = /تفاصيل|ملف|قائمه|اعرض|اظهر|كل|details|list|show/.test(q);
  const operation = asksList ? "list" : asksCount ? "count" : "summary";
  if (/اقضيلي|اقضلي|قضيلي|aqdili/.test(q)) return { module: "aqdili", operation };
  if (/توصيل|طرد|طرود|delivery|parcel/.test(q)) return { module: "delivery", operation };
  if (/متاجر|متجر|منتجات|stores|store/.test(q)) return { module: "stores", operation };
  if (/وظائف|الوظائف|عمل|jobs|job/.test(q)) return { module: "jobs", operation };
  return null;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ ok: false, error: "method_not_allowed" }, 405);
  const origin = req.headers.get("origin");
  if (origin && origin !== ORIGIN) return reply({ ok: false, error: "origin_not_allowed" }, 403);
  const authorization = req.headers.get("authorization") || "";
  if (!/^Bearer\s+\S+$/i.test(authorization)) return reply({ ok: false, error: "authentication_required" }, 401);

  const url = Deno.env.get("SUPABASE_URL");
  const anon = Deno.env.get("SUPABASE_ANON_KEY");
  if (!url || !anon) return reply({ ok: false, error: "server_configuration_error" }, 500);
  const db = createClient(url, anon, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await db.auth.getUser();
  if (authError || !authData.user) return reply({ ok: false, error: "invalid_session" }, 401);

  const { data: isOwner, error: ownerError } = await db.rpc("nexora_is_delivery_owner");
  if (ownerError) return reply({ ok: false, error: "owner_permission_check_failed" }, 500);
  if (isOwner !== true) return reply({ ok: false, error: "owner_only" }, 403);

  let body: { command?: unknown; limit?: unknown };
  try { body = await req.json(); } catch { return reply({ ok: false, error: "invalid_json" }, 400); }
  if (typeof body.command !== "string" || !body.command.trim() || body.command.length > 300) {
    return reply({ ok: false, error: "command_required_or_too_long" }, 400);
  }
  const plan = resolveCommand(body.command);
  if (!plan) return reply({ ok: false, error: "unsupported_command", supported: ["اقضيلي", "التوصيل", "المتاجر", "الوظائف"] }, 400);
  const limit = Math.max(1, Math.min(Number.isInteger(body.limit) ? Number(body.limit) : 30, 100));

  // All queries are fixed, read-only, and run with the caller's JWT so RLS remains active.
  // Existing delivery/Aqdili records are test data until independently verified.
  const dataClassification = "existing_records_may_be_test_data";
  let query: any;
  let fields: string;
  if (plan.module === "aqdili") {
    query = db.from("nexora_aqdili_owner_cards").select("order_id,service_status,owner_received_at,courier_reported_at,delivered_at,updated_at", { count: "exact" }).order("updated_at", { ascending: false });
    fields = "order_id,service_status,owner_received_at,courier_reported_at,delivered_at,updated_at";
  } else if (plan.module === "delivery") {
    query = db.from("nexora_delivery_orders").select("id,status,service_type,created_at,updated_at", { count: "exact" }).order("created_at", { ascending: false });
    fields = "id,status,service_type,created_at,updated_at";
  } else if (plan.module === "stores") {
    query = db.from("nexora_delivery_merchants").select("id,store_name,store_category,status,created_at", { count: "exact" }).order("created_at", { ascending: false });
    fields = "id,store_name,store_category,status,created_at";
  } else {
    query = db.from("nexora_jobs_listings").select("id,work_type,status,created_at", { count: "exact" }).order("created_at", { ascending: false });
    fields = "id,work_type,status,created_at";
  }

  if (plan.operation === "count") {
    const { count, error } = await query.limit(1);
    if (error) return reply({ ok: false, error: "read_failed", detail: error.message }, 400);
    return reply({ ok: true, module: plan.module, operation: "count", total: count ?? 0, readOnly: true, dataClassification });
  }
  const { data, count, error } = await query.limit(limit);
  if (error) return reply({ ok: false, error: "read_failed", detail: error.message }, 400);
  const records = Array.isArray(data) ? data : [];
  const countsByStatus: Record<string, number> = {};
  if (plan.operation === "summary") {
    // Summary counts are calculated only from the returned sample and are labelled as such.
    for (const row of records) {
      const status = String(row.status ?? row.service_status ?? "غير محدد");
      countsByStatus[status] = (countsByStatus[status] || 0) + 1;
    }
  }
  return reply({
    ok: true, module: plan.module, operation: plan.operation, total: count ?? records.length,
    records: plan.operation === "list" ? records : undefined,
    sampleCount: records.length,
    countsByStatus: plan.operation === "summary" ? countsByStatus : undefined,
    countsScope: plan.operation === "summary" ? "returned_sample_only" : undefined,
    truncated: records.length < (count ?? records.length),
    fields, readOnly: true, dataClassification,
  });
});
