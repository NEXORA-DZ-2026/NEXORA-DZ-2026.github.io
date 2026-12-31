import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "https://nexora-dz-2026.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const MAX_BYTES = 50 * 1024 * 1024;
const ALLOWED_TYPES = new Set(["audio/mpeg","audio/mp3","audio/mp4","audio/aac","audio/ogg","audio/wav","audio/webm"]);
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ ok: false, error: "method_not_allowed" }, 405);
  const origin = req.headers.get("origin");
  if (origin && origin !== "https://nexora-dz-2026.github.io") return json({ ok: false, error: "origin_not_allowed" }, 403);
  const authorization = req.headers.get("authorization") || "";
  if (!/^Bearer\s+\S+$/i.test(authorization)) return json({ ok: false, error: "authentication_required" }, 401);
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!supabaseUrl || !anonKey) return json({ ok: false, error: "server_configuration_error" }, 500);
  const supabase = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: authData, error: authError } = await supabase.auth.getUser();
  const user = authData?.user;
  if (authError || !user) return json({ ok: false, error: "invalid_session" }, 401);
  const { data: canManageMusic, error: permissionError } = await supabase.rpc("is_nexora_music_admin");
  if (permissionError) return json({ ok: false, error: "permission_check_failed" }, 500);
  if (canManageMusic !== true) return json({ ok: false, error: "owner_or_music_admin_required" }, 403);
  let form: FormData;
  try { form = await req.formData(); } catch { return json({ ok: false, error: "multipart_form_required" }, 400); }
  const file = form.get("file");
  const title = String(form.get("title") || "").trim().slice(0, 160);
  const artist = String(form.get("artist") || "").trim().slice(0, 120);
  const categoryRaw = String(form.get("category") || "global").trim();
  const rightsConfirmed = String(form.get("rights_confirmed") || "") === "true";
  const rightsNote = String(form.get("rights_note") || "").trim().slice(0, 1000);
  if (!(file instanceof File)) return json({ ok: false, error: "audio_file_required" }, 400);
  if (!title) return json({ ok: false, error: "title_required" }, 400);
  if (!artist) return json({ ok: false, error: "artist_required" }, 400);
  if (!rightsConfirmed || !rightsNote) return json({ ok: false, error: "rights_confirmation_required" }, 400);
  if (!ALLOWED_TYPES.has((file.type || "").toLowerCase())) return json({ ok: false, error: "unsupported_audio_type" }, 415);
  if (file.size < 1 || file.size > MAX_BYTES) return json({ ok: false, error: "file_size_out_of_range" }, 413);
  const allowedCategories = new Set(["new","trending","old","algerian","arabic","global"]);
  const category = allowedCategories.has(categoryRaw) ? categoryRaw : "global";
  const original = file.name.split(/[\\/]/).pop() || "track";
  const extension = (original.split(".").pop() || "mp3").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 8) || "mp3";
  const objectPath = `library/${user.id}/${crypto.randomUUID()}.${extension}`;
  const { error: uploadError } = await supabase.storage.from("music-library").upload(objectPath, file, {
    contentType: file.type, upsert: false, cacheControl: "3600",
  });
  if (uploadError) return json({ ok: false, error: "storage_upload_failed", detail: uploadError.message }, 400);
  const { data: publicData } = supabase.storage.from("music-library").getPublicUrl(objectPath);
  const { data: inserted, error: insertError } = await supabase.from("music_library").insert({
    title, artist, category, status: category, audio_url: publicData.publicUrl, cover_url: null,
    created_by: user.id, is_active: true, source_type: "audio", source_url: null, rights_note: rightsNote,
  }).select("id,title,artist,category,status,audio_url,created_at").single();
  if (insertError || !inserted) {
    await supabase.storage.from("music-library").remove([objectPath]);
    return json({ ok: false, error: "library_record_insert_failed", detail: insertError?.message || "no_record_returned" }, 400);
  }
  return json({ ok: true, verified: true, track: inserted });
});
