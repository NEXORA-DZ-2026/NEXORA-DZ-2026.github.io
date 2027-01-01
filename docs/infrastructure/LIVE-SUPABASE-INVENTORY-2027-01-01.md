# NEXORA — Read-only Supabase inventory (2027-01-01)

**Status:** evidence snapshot only. No database, Auth, Storage, Edge Function, DNS, or production setting was changed.
**Scope:** connected Supabase project inventory, catalog metadata, function definitions for five anonymous-callable SECURITY DEFINER RPCs, and Supabase security findings. No user-row contents, credentials, secrets, or token values were queried.

## 1. Project and migration baseline

- Supabase project status: `ACTIVE_HEALTHY`.
- PostgreSQL engine: 17.
- Region: `eu-west-1`.
- The project has an applied migration history; the repository and live migration history still require a formal drift comparison before migration or cutover.
- This is a live metadata snapshot, not a full production configuration or data audit.

## 2. Database inventory

Catalog query returned application and managed schemas with these table counts:

| Schema | Tables |
|---|---:|
| public | 102 |
| private | 3 |
| auth | 27 |
| storage | 10 |
| realtime | 10 |
| cron | 2 |
| net | 2 |
| vault | 1 |
| supabase_migrations | 1 |

The catalog query counted 131 RLS-enabled tables and 332 policies across schemas. These aggregate counts include Supabase-managed schemas and must not be interpreted as a count of application tables or proof that every application policy is correct.

### Application tables with RLS enabled but no policies

Supabase security findings identify seven application tables:

- `private.nexora_signup_verifications`
- `public.nexora_ad_event_dedup`
- `public.nexora_ai_image_usage`
- `public.nexora_ai_model_registry`
- `public.nexora_app_installations`
- `public.nexora_platform_settings`
- `public.nexora_video_sources`

**Interpretation:** RLS enabled with no policies generally blocks ordinary Data API access. This may be intentional for backend-only tables, but it must be verified against table grants, Edge Functions, RPCs, and actual feature requirements. Do not add broad policies merely to silence the finding.

## 3. Storage bucket inventory

Eight buckets were observed:

| Bucket | Public | Size limit | Allowed MIME types |
|---|---|---:|---|
| music-library | yes | 50 MiB | audio and image allowlist |
| nexora-ad-creatives | yes | 50 MiB | image, video, audio allowlist |
| nexora-ad-payment-proofs | no | 5 MiB | JPEG, PNG, WebP, PDF |
| nexora-delivery-files | no | 5 MiB | JPEG, PNG, WebP |
| nexora-marketplace-products | yes | 5 MiB | JPEG, PNG, WebP, GIF |
| nexora-message-media | no | not set | not set |
| nexora-stories | no | 50 MiB | not set |
| public-media | yes | 50 MiB | not set |

Public bucket status concerns object retrieval visibility; it does not by itself prove that upload policies are safe. Private buckets with no size or MIME restrictions need a targeted review of upload paths, object policies, and server-side validation. No bucket settings were changed.

## 4. SECURITY DEFINER function exposure

The catalog contains 152 SECURITY DEFINER functions in the `public` schema. Supabase security findings report:
- 5 public-schema SECURITY DEFINER functions callable by `anon`.
- 128 public-schema SECURITY DEFINER functions callable by `authenticated`.

The remaining functions and all 128 authenticated-callable functions require function-by-function review. EXECUTE permission alone is not proof of exploitability; each function's identity checks, input validation, data scope, transaction behavior, search path, and caller expectations must be assessed.

### Five anonymous-callable functions inspected

All five explicitly set an empty `search_path` and schema-qualify referenced objects. This is a useful hardening measure, but it does not replace authorization and abuse-control review.

1. `public.nexora_public_submit_recipient_baridimob_payment(text,text)`
   - Accepts a tracking code and payment reference and updates a matching recipient-paid order to pending verification.
   - Checks code format, order state, payment method, recipient-pays eligibility, and duplicate submission; emits owner/staff notifications.
   - Anonymous invocation is part of the public recipient-payment flow, but it is an unauthenticated write protected primarily by possession of the tracking code.
   - **Review priority: high.** Verify tracking-code entropy and issuance, attempt throttling at the trusted edge, duplicate/race behavior, payment-reference validation, notification abuse limits, and whether the function can be invoked through any path that bypasses intended UI controls.

2. `public.nexora_public_track_delivery_parcel(text)`
   - Returns tracking code, order status, payment method/status, and timestamps for matching active orders.
   - Does not return customer identity, phone, address, or message content.
   - Review whether the exposed payment metadata and lifecycle timestamps are necessary for public tracking and confirm tracking-code entropy and throttling.

3. `public.nexora_public_track_merchant_parcel(text)`
   - Returns parcel status, timestamps, payment metadata, delivery-fee payer, and service fee.
   - Does not return customer contact details in the inspected function.
   - Review whether the fee and payer fields should be visible to anyone holding the tracking code.

4. `public.nexora_public_track_purchase(text)`
   - Returns a bounded JSON response containing tracking status, payment metadata, fee/payer fields, and up to 40 allowlisted lifecycle events.
   - Does not return customer contact details in the inspected function.
   - Review data minimization and public tracking-code abuse controls.

5. `public.nexora_record_app_install(uuid,text)`
   - Inserts a caller-supplied installation UUID and normalized platform into the installations table, with duplicate IDs ignored.
   - **Review priority: medium.** Verify UUID generation and uniqueness assumptions, rate limiting, and protection against synthetic-install inflation.

No EXECUTE grants were revoked and no function definitions were changed.

## 5. Authentication findings

Supabase security findings currently report:
- Leaked-password protection is disabled.
- Phone OTP length is below the recommended 8-digit threshold.

These are configuration findings, not proof of a known account compromise. Enabling or changing Auth settings can affect signup, verification, recovery, and existing user journeys; changes require a separate impact review, controlled test, and explicit approval.

## 6. Prioritized next audit steps

1. Review the five anonymous-callable RPCs against their intended public flows; test rate limits, enumeration resistance, and abuse scenarios in an isolated environment.
2. Audit the 128 authenticated-callable SECURITY DEFINER functions in small batches, starting with owner/admin, delivery assignment/payment, profile/privacy, messaging, and quota/AI functions.
3. Determine whether the seven RLS-without-policy application tables are intentionally backend-only; inspect grants and every caller before changing policies.
4. Inspect Storage object policies and upload implementations, especially private message media and story media limits/type validation.
5. Review Auth OTP and leaked-password settings with a compatibility test plan before changing configuration.
6. Compare live schema/functions/policies with repository migrations and record drift; do not apply migrations as part of this inventory.
7. Repeat security/performance/health checks after each approved change and preserve before/after evidence.

## 7. Boundaries

- Read-only inventory only; no schema, policy, grants, function, bucket, Auth, Edge Function, or production data mutation occurred.
- No production credentials or secret values were read or recorded.
- The findings are a point-in-time snapshot. They do not replace penetration testing, full source review, storage object-policy testing, backup/restore drills, or real-device acceptance tests.


## 8. Follow-up grant verification for the seven RLS-without-policy tables

A read-only `information_schema.table_privileges` query checked `anon`, `authenticated`, `service_role`, and `PUBLIC` grants for the seven application tables listed above.

- No direct table privileges were returned for `anon`, `authenticated`, or `PUBLIC` on these seven tables.
- `service_role` has backend privileges on the verification, AI image usage, and video-source tables.
- The app-installation, ad-deduplication, AI model registry, and platform-settings tables expose only selected service-role privileges (including non-row privileges such as TRIGGER/REFERENCES/TRUNCATE); no direct client-role row access was returned.
- This supports the interpretation that these are intentionally backend-only tables, but it does not prove that every SECURITY DEFINER function or service-role caller is safe. Function bodies and service-role secret handling still need review.

This is a useful narrowing of the seven-table finding: **no direct anon/authenticated table grant was observed in this query**, so no broad RLS policy should be added to these tables just to remove the linter warning.


## 9. Storage object-policy review (read-only)

The live `storage.objects` policy catalog was inspected. Observed controls include:

- Private message media: authenticated uploads are constrained to the caller's user folder and a conversation where the caller is a member; reads require an attachment record and conversation membership.
- Delivery files: upload and read paths are constrained by order/application/complaint folders and ownership, active courier assignment, or explicit staff/owner permissions.
- Ad payment proofs: private bucket; uploader and the designated owner are the readers; upload/delete paths are scoped to the uploader folder.
- Story/post media: uploads/deletes are scoped to the caller's folder; authenticated reads are tied to unexpired stories or posts visible under the relevant visibility helper.
- Marketplace product images: public reads are explicitly enabled; upload/update/delete are scoped to the authenticated merchant's own folder and an active merchant record.
- Music library: public reads are explicitly enabled; writes are limited to music administrators.
- Ad creatives: public reads are explicitly enabled; writes and updates are scoped to the caller's own folder.
- Public media: own-folder upload/delete policies were observed; the bucket itself is public, so object retrieval is not private.

**Follow-up items:** the `nexora-message-media` bucket currently has no bucket-level size limit or MIME allowlist, and `nexora-stories` has no bucket-level MIME allowlist. Verify that all upload paths enforce byte-size, actual file-type/content validation, and safe processing server-side. Also test that object paths cannot be forged to bypass the corresponding row/participant checks. This catalog review is not a runtime upload-abuse test.


## 10. Critical migration-source reconciliation finding — corrected by migration-name comparison

A read-only comparison was made between the live Supabase migration history and the SQL files in `supabase/migrations/` on this branch. The comparison was refined to compare both migration version identifiers and migration names; version-only matching had overstated the number of repository migrations absent from the live history.

- Live Supabase migration history: **192** records.
- Repository migration directory: **7** SQL files.
- Exact version matches: **2**.
- Repository migration names that also appear in live history: **6 of 7**.
- Four of those six matching names were applied under different version identifiers than the repository filenames.
- One repository migration name has no matching name in the live history: `nexora_social_promotion_requests`.
- **186 live migration names have no matching SQL source file in this repository directory.**

The four matching names with different version identifiers are:

| Repository file version | Live applied version | Migration name |
|---|---|---|
| 20261231180000 | 20261231154821 | nexora_ai_image_daily_quota |
| 20261231181000 | 20261231154942 | harden_nexora_ai_image_quota |
| 20261231182000 | 20261231155033 | use_algeria_local_day_for_image_quota |
| 20261231183000 | 20261231160100 | nexora_harden_ai_chat_quota_server_only |

The two exact version/name matches are `optimize_owner_creator_rls_and_fk_indexes` and `add_secure_per_user_ai_chat_quota`.

### Source-recovery checks performed

- The current `main` branch has the same seven migration files as this PR branch.
- GitHub path history for `supabase/migrations` currently exposes one merge commit containing the seven-file migration directory; no earlier migration SQL sources were found in that path history.
- The legacy `alaeddinelassoui6-lgtm/ALA-EXPRES` repository is a small static HTML/PWA repository and has no `supabase/migrations` directory.
- No SQL was reconstructed or applied from migration names alone.

**Severity: critical for reproducible recovery and portability.** The repository is not currently a complete source-of-truth for the live database's migration history. The 186 live migration names without source files include application-specific schema and policy changes; a fresh environment cannot be assumed to reconstruct the current database from the repository.

The one unmatched repository migration, `nexora_social_promotion_requests`, must also be checked against the live schema before deciding whether it is obsolete, unapplied, superseded, or recorded under another name. Do not apply it merely because it exists in Git.

**Do not** apply unmatched migrations automatically, mark missing versions as applied, reset migration history, or edit live migration records to force alignment. The next safe step is to preserve a read-only live schema/catalog snapshot (tables, columns, constraints, indexes, views, functions, triggers, policies, grants and storage policies), then recover original SQL from trusted backups, Supabase migration artifacts, or the developer's original environment. Reconcile each object and dependency against the live database, and verify the resulting baseline in an isolated restore before any rebuild, provider migration, or destructive operation.

This comparison is based on migration version/name metadata and repository path history. It does not prove that matching SQL file contents are byte-identical to the original applied SQL, nor does it replace a full object-by-object schema drift audit.
