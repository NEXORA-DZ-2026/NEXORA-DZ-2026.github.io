import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

function b64url(input: Uint8Array | string) {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : input;
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

function pemBytes(pem: string) {
  const body = pem.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g, "");
  return Uint8Array.from(atob(body), c => c.charCodeAt(0));
}

async function firebaseAccessToken(sa: any) {
  const now = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = b64url(JSON.stringify({
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  }));
  const unsigned = header + "." + claim;
  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemBytes(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(unsigned),
  ));
  const assertion = unsigned + "." + b64url(signature);
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok || !payload.access_token) throw new Error("Firebase authentication failed");
  return payload.access_token as string;
}

async function readJsonLimited(req: Request, maxBytes: number): Promise<any> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) throw new Error("BODY_TOO_LARGE");
  if (!req.body) throw new Error("INVALID_BODY");
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new Error("BODY_TOO_LARGE");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder().decode(bytes));
}

Deno.serve(async (req: Request) => {
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const suppliedSecret = req.headers.get("x-nexora-hook-secret") ?? "";
    if (!suppliedSecret || suppliedSecret.length < 32) return json({ error: "Unauthorized" }, 401);

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const secretKeys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    const serviceKey = secretKeys.default;
    const serviceAccountRaw = Deno.env.get("FIREBASE_SERVICE_ACCOUNT_JSON");
    if (!serviceKey || !serviceAccountRaw) return json({ error: "Server configuration incomplete" }, 500);

    const admin = createClient(supabaseUrl, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: expectedSecret, error: secretError } = await admin.rpc("nexora_get_push_hook_secret");
    if (secretError || typeof expectedSecret !== "string" || expectedSecret !== suppliedSecret) {
      return json({ error: "Unauthorized" }, 401);
    }

    let body: any;
    try { body = await readJsonLimited(req, 4096); }
    catch (error) {
      const tooLarge = error instanceof Error && error.message === "BODY_TOO_LARGE";
      return json({ error: tooLarge ? "Request too large" : "Invalid JSON" }, tooLarge ? 413 : 400);
    }
    const notificationId = typeof body.notification_id === "string" ? body.notification_id : "";
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(notificationId)) {
      return json({ error: "Invalid notification id" }, 400);
    }

    const { data: notification, error: notificationError } = await admin
      .from("notifications")
      .select("id,user_id,type,content")
      .eq("id", notificationId)
      .maybeSingle();
    if (notificationError) throw notificationError;
    if (!notification) return json({ ok: true, skipped: "notification_not_found" });

    const { data: devices, error: deviceError } = await admin
      .from("nexora_fcm_device_tokens")
      .select("id,fcm_token")
      .eq("user_id", notification.user_id);
    if (deviceError) throw deviceError;
    if (!devices?.length) return json({ ok: true, sent: 0, skipped: "no_registered_devices" });

    const sa = JSON.parse(serviceAccountRaw);
    if (sa.project_id !== "nexora-cefe0" || !sa.client_email || !sa.private_key) {
      throw new Error("Firebase service account configuration is invalid");
    }
    const accessToken = await firebaseAccessToken(sa);
    const title = String(notification.type || "").startsWith("delivery_")
      ? "NEXORA Delivery"
      : "NEXORA";
    const content = String(notification.content || "لديك إشعار جديد في NEXORA").slice(0, 900);
    const results = await Promise.all(devices.map(async (device: { id: string; fcm_token: string }) => {
      const response = await fetch(
        `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`,
        {
          method: "POST",
          headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            message: {
              token: device.fcm_token,
              notification: { title, body: content },
              data: {
                notification_id: notification.id,
                type: String(notification.type || "notification"),
                url: "https://nexora-dz-2026.github.io/?open=notifications",
              },
              webpush: {
                fcmOptions: { link: "https://nexora-dz-2026.github.io/?open=notifications" },
                notification: { icon: "https://nexora-dz-2026.github.io/icon.svg", badge: "https://nexora-dz-2026.github.io/icon.svg" },
              },
            },
          }),
        },
      );
      const result = await response.json().catch(() => ({}));
      if (!response.ok) {
        const details = JSON.stringify(result);
        if (response.status === 404 || details.includes("UNREGISTERED")) {
          await admin.from("nexora_fcm_device_tokens").delete().eq("id", device.id);
        }
        return { ok: false, status: response.status };
      }
      return { ok: true };
    }));

    return json({
      ok: results.some(result => result.ok),
      sent: results.filter(result => result.ok).length,
      failed: results.filter(result => !result.ok).length,
    });
  } catch (error) {
    console.error("NEXORA push dispatch failed:", error);
    return json({ error: "Push dispatch failed" }, 500);
  }
});