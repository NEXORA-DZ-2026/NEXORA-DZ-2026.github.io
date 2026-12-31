# NEXORA owner music upload

The Edge Function `nexora-owner-music-upload` is deployed with JWT verification enabled.

## Flow
1. An authenticated owner or explicitly delegated music administrator enters the music library manager.
2. The owner command «حمّل أغنية إلى مكتبة الموسيقى» opens the phone file picker.
3. The UI asks for title, artist, explicit rights confirmation, and a short rights/source note.
4. The Edge Function validates the Supabase user session and calls `is_nexora_music_admin()` using that user's JWT.
5. It validates audio MIME type and the 50 MiB bucket limit, uploads to `music-library`, and inserts a `music_library` row.
6. It returns success only after both Storage and database insertion succeed. If the row insert fails, it removes the uploaded object.

## Security and limits
- JWT verification is enabled at the Edge Function gateway.
- The endpoint does not trust client-supplied role fields.
- No arbitrary YouTube ripping or third-party URL downloading is performed.
- The client must not announce success until it receives `{ ok: true, verified: true, track }`.
- Existing RLS policies and bucket settings are reused; this change does not alter them.
- The PWA UI change and source are in the development branch only; no Pages production deployment or PR merge was performed.
- A real authenticated end-to-end upload still needs to be performed by the owner in the app.
