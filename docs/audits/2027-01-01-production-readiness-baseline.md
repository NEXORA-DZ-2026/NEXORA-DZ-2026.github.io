# NEXORA production-readiness baseline audit — 2027-01-01

## Scope and safety

This is a read-only baseline audit of the current Supabase project and the GitHub `main` branch. The project owner reports that existing accounts are test accounts only. That does not make database contents, credentials, storage objects, or configuration disposable.

**No production database changes were made. No accounts or data were deleted. No external service was disconnected. No deployment or branch merge was performed.**

## Confirmed current state

- Supabase project status: `ACTIVE_HEALTHY`.
- PostgreSQL engine: 17.
- Region: `eu-west-1`.
- GitHub Pages currently serves a single large Arabic RTL `index.html` (1,262,742 characters at audit time).
- `sw.js` uses cache name `nexora-v253`; it precaches the app shell and applies same-origin GET caching. It does not cache third-party requests or POST requests.
- The frontend contains references to external hosts/services, including Supabase, Firebase SDK assets, jsDelivr/unpkg, YouTube, Jamendo, MyMemory, IPWho.is, Google/AdSense and OpenStreetMap. This is a source scan, not proof every integration is active at runtime.
- Architecture PR #55 remains an open draft. Its two CI workflows passed for head commit `ea586add23e49ecb8f9bd13f9573e783399d4246`; these are structural checks, not real-device or production load tests.

## Database security findings (read-only SQL verification)

A catalog query independently confirmed the current Supabase security-advisor counts:

1. **Seven tables have RLS enabled and zero policies**:
   - `private.nexora_signup_verifications`
   - `public.nexora_ad_event_dedup`
   - `public.nexora_ai_image_usage`
   - `public.nexora_ai_model_registry`
   - `public.nexora_app_installations`
   - `public.nexora_platform_settings`
   - `public.nexora_video_sources`

   RLS enabled with no policies generally denies direct access through the API roles, but the intended access path must be confirmed for each table (trusted functions, service role, or authenticated owner/admin workflows). Do not add broad policies merely to clear the warning.

2. **128 public SECURITY DEFINER functions are executable by the authenticated role.** This is not automatically a vulnerability: many functions implement privileged workflows and must perform their own identity, ownership, role, and input checks. Review definitions and grants function-by-function before revoking anything.

3. **Five public SECURITY DEFINER functions are executable by anon**:
   - `nexora_public_submit_recipient_baridimob_payment(text,text)`
   - `nexora_public_track_delivery_parcel(text)`
   - `nexora_public_track_merchant_parcel(text)`
   - `nexora_public_track_purchase(text)`
   - `nexora_record_app_install(uuid,text)`

   The tracking and payment functions appear to support intentionally public tracking/payment-submission flows. They validate tracking-code formats and expose limited order status/payment fields, but these public interfaces still require abuse/rate-limit, information-disclosure, and workflow review. The app-install function accepts caller-provided installation UUIDs and should be assessed for spam/metric manipulation. Do not revoke these grants until the product flow is replaced and tested.

4. Supabase advisors also reported:
   - Phone OTP length below the recommended 8 digits.
   - Leaked-password protection disabled.

   Review current Auth configuration and enable stronger controls where supported without breaking the test sign-up flow.

## Free global hosting path

- Keep the current GitHub Pages deployment unchanged while a separate staging deployment is prepared.
- Evaluate Cloudflare Pages Free for the static frontend only. Confirm current account limits, build behavior, custom-domain requirements, and Git integration before relying on it.
- Cloudflare Pages hosting does **not** replace Supabase Auth, PostgreSQL, Storage, Realtime, Edge Functions, push delivery, or media processing.
- A migration to a free host is not a migration to owned infrastructure. It is a zero-cost/low-cost interim hosting option subject to provider terms and quotas.
- Do not put Supabase service-role keys, database passwords, signing secrets, or private API credentials in frontend code or repository files.

## Required next gates

1. Back up the database schema and test data; verify restore into a separate disposable project before any destructive migration.
2. Map all seven RLS/no-policy tables to their actual callers and required roles. Add least-privilege policies or keep them inaccessible from client roles as intended.
3. Review all 128 authenticated SECURITY DEFINER functions, prioritizing owner/staff/payment/courier/account-management functions. Verify `auth.uid()`, ownership checks, role checks, fixed `search_path`, input validation, and grants.
4. Review the five anon-executable functions for tracking-code entropy, enumeration resistance, response minimization, rate limiting, payment abuse, and fake-install abuse.
5. Review Auth OTP and leaked-password settings.
6. Build a Cloudflare Pages staging deployment from a separate branch and verify the full PWA, routing, asset paths, headers, caching, and rollback. Do not switch the production domain until manual Android and desktop checks pass.
7. Inventory each external integration and replace it one at a time with a tested self-hosted/open-source alternative where feasible. Do not simply remove URLs or SDKs: doing so can break core functionality.

## Acceptance rule

A task is complete only when automated checks pass, the relevant end-to-end flows are tested, and manual device testing is recorded where required. A successful static build or CI run alone is not evidence of global scale, full independence, or production readiness.
