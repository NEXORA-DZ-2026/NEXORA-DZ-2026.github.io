# NEXORA — Database Security Baseline v1

**Assessment date:** 2026-12-31  
**Target:** Supabase project `axobukkkzamsejlemzhn`  
**Scope:** Read-only catalog inspection and Supabase Security Issues checks. No production schema, policy, credential, or Auth setting was changed.

## Executive result

The database is **not yet security-verified**. Supabase's security checks returned warnings that require deliberate review. The assessment is a baseline, not a penetration test and not proof that no compromise has occurred.

## Observed snapshot

- 153 tables across application and platform schemas.
- 127 tables have RLS enabled; 26 tables do not. The RLS-disabled list includes Supabase-managed `auth`, `net`, `realtime`, `vault`, migration metadata, and two `private` schema tables. Do not bulk-enable RLS across managed schemas.
- 327 RLS policies were present.
- No RLS-disabled table was reported in the `public` schema in the catalog review.
- Seven tables were flagged by the Supabase linter as RLS-enabled with no policies. This commonly means deny-by-default, but grants and intended server access still need verification.
- Five `public SECURITY DEFINER` functions are executable by `anon`; 126 are executable by `authenticated`.
- Supabase Auth reports leaked-password protection disabled and phone OTP length below its recommended minimum.
- The GitHub development branch `ai/nexora-ai-foundation` was reported with branch protection disabled. No production branch or release was changed.

## Anonymous SECURITY DEFINER functions requiring explicit product-owner review

1. `nexora_public_submit_recipient_baridimob_payment(text,text)`
2. `nexora_public_track_delivery_parcel(text)`
3. `nexora_public_track_merchant_parcel(text)`
4. `nexora_public_track_purchase(text)`
5. `nexora_record_app_install(uuid,text)`

These are not all automatically vulnerabilities. Public tracking and recipient payment submission may be intentional product flows. Before changing grants, review the exact returned fields, tracking-code entropy, abuse/rate limits, replay behavior, idempotency, and notification-spam resistance. The app-install RPC should be assessed separately for whether anonymous access is actually required.

The inspected functions set an empty `search_path`, which is a positive hardening control. It does not replace authorization and abuse testing.

## Seven RLS-enabled tables with no policies

- `private.nexora_signup_verifications`
- `public.nexora_ad_event_dedup`
- `public.nexora_ai_image_usage`
- `public.nexora_ai_model_registry`
- `public.nexora_app_installations`
- `public.nexora_platform_settings`
- `public.nexora_video_sources`

No-policy RLS usually denies API roles, but verify grants and intended server-only access. Do not add broad policies just to silence the linter.

## Private schema findings

The two inspected private tables `private.nexora_phone_signup_attempts` and `private.nexora_verified_rpc_function_backup` have no RLS. The inspected table grants were limited to `postgres` and `service_role`, with no `anon` or `authenticated` table grants. Keep the schema unexposed and consider enabling RLS as defense in depth after confirming every server-side access path and testing it. The function-backup table should be treated as highly sensitive source material.

## Required remediation order

### P0 — Close exposure and protect privileged operations
- Review every anonymous RPC above; remove anonymous execution only where the product does not require it.
- Add abuse controls for public tracking/payment submission: request throttling, idempotency, strict response minimization, monitoring, and generic errors.
- Review every authenticated SECURITY DEFINER function by signature and body. Verify identity, ownership, staff permission, owner permission, input bounds, transaction safety, and no caller-controlled privilege escalation.
- Confirm no client-controlled `user_metadata` is used for authorization; use trusted app metadata or server-side role tables.
- Ensure every SECURITY DEFINER function uses a fixed safe search path and schema-qualified object references.

### P1 — Auth and account protection
- Enable leaked-password protection after reviewing the current Auth configuration.
- Increase phone OTP length to at least the current Supabase recommendation (8 digits), and test expiry, resend throttling, replay prevention, and brute-force limits.
- Review session lifetime, refresh-token rotation, account recovery, phone/email change, and MFA for owner/staff accounts.
- Require stronger authentication for owner and staff actions; never rely on a UI-hidden control.

### P2 — Data access and storage
- Inventory every public table, view, RPC, Storage bucket, and object policy.
- Verify RLS on every exposed table and view; use security-invoker views where supported.
- Check UPDATE policies for both `USING` and `WITH CHECK`.
- Test cross-account access denial for profiles, messages, groups, media, delivery addresses, store orders, staff records, and AI jobs.
- Verify private buckets, signed URL expiry, upload size/type limits, and object ownership.

### P3 — Recovery and operational independence
- Establish encrypted, independent database and object-storage backups with a separate access boundary.
- Run a restore drill into an isolated environment and measure RPO/RTO; a backup that has never been restored is unproven.
- Export schema, migrations, policies, Storage metadata, and deployment configuration regularly.
- Maintain a documented migration path away from hosted Supabase while preserving a tested rollback path. Do not cut over until parity, restore, security, and load tests pass.
- Keep service-role keys and all secrets server-side; rotate credentials through a documented process.

### P4 — Supply chain and release integrity
- Enable GitHub branch protection/rulesets: require pull requests, required CI checks, block force pushes and branch deletion, and restrict direct pushes to release branches.
- Pin dependencies, commit lockfiles, scan dependencies and secrets, and produce reproducible release artifacts.
- Sign releases where practical and keep an audit trail of deployments.

## Acceptance gates

Do not call the database hardened until:
1. All P0 functions have reviewed authorization tests, including cross-user and anonymous negative tests.
2. RLS/GRANT tests cover every exposed table, view, and Storage bucket.
3. Auth brute-force, OTP expiry/replay, session revocation, and owner MFA tests pass.
4. Backup restore has been executed successfully in an isolated environment.
5. Security advisors show no unresolved critical/high issues, and remaining warnings have documented owner-approved exceptions.
6. A repeatable security test run is attached to the release commit.

## Evidence and limitations

- Supabase Security Issues check: completed; findings described above.
- PostgreSQL catalog queries: read-only.
- GitHub Actions run `53020128482`: all 14 listed steps completed successfully, including the private chat worker type-check.
- No penetration test, production attack simulation, Storage policy audit, restore drill, or full RPC body review has been completed.
- This report contains no user records, credentials, or private keys.


## RLS verification-gate interpretation correction (2026-12-31)

A follow-up query checked the `pg_policies.permissive` column directly. The 72 `nx_gate_*` and 4 `nexora_fcm_verified_gate_*` policies (76 total across 68 tables) are all **RESTRICTIVE**, not PERMISSIVE. PostgreSQL combines restrictive policies with AND, so these gates do not broaden row access; they add a verification requirement alongside table-specific policies. An earlier preliminary interpretation that they exposed cross-account records was incorrect and is withdrawn. Do not remove these policies. The proposed cleanup migration was deleted before application. A read-only regression assertion now verifies that the gates remain restrictive.

This does not replace a complete review of every permissive table policy, SECURITY DEFINER function, Storage object policy, or cross-account test.


## Anonymous RPC and Storage review

A follow-up read-only review is documented in `docs/security/ANONYMOUS-RPC-AND-STORAGE-REVIEW-v1.md`. Five anonymous SECURITY DEFINER RPCs were inspected. Their return payloads do not include customer phone/address/name; the public payment submission uses the tracking code as a bearer capability and updates only the pending-payment flow after validating order state and payer. Abuse/rate limits are not proven at the database layer and remain a required control. The public purchase tracking endpoint still accepts a legacy 64-bit NXP code; migrate it to 96-bit or stronger and add rate limiting.

Storage snapshot: public buckets are `music-library`, `nexora-ad-creatives`, `nexora-marketplace-products`, and `public-media`; private buckets are `nexora-ad-payment-proofs`, `nexora-delivery-files`, `nexora-message-media`, and `nexora-stories`. Selected reference counts found no post/story references to `public-media` at assessment time, but public bucket objects remain publicly downloadable by URL. A full content-level scan and two-account object-access tests remain outstanding.


## Broad SELECT policy review

A read-only scan found three unconditional authenticated SELECT policies. `nexora_ad_pricing` exposes campaign type and public price-per-day values; `nexora_ad_settings` exposes display flags and AdSense client/slot identifiers. These are public-facing configuration and were retained. `nexora_marketplace_product_reactions` exposed all reaction rows regardless of product availability or merchant status; this was judged broader than necessary. A narrowly scoped replacement migration and structural test were committed on the development branch and tested inside a transaction that was rolled back. The production policy remains unchanged pending isolated two-account tests and approval. See `docs/security/BROAD-READ-POLICY-REVIEW-v1.md` and `docs/security/MARKETPLACE-REACTION-PRIVACY-v1.md`.

## Delivery RPC authorization smoke test — 2026-12-31

Executed a rollback-only SQL claim-context test as an existing ordinary non-owner account against ten delivery SECURITY DEFINER operations:
- courier-wide history read;
- customer cancellation, return request, and cash-payment selection against a random nonexistent order;
- courier live-location update;
- courier assignment status transition;
- courier delivery report and customer-refusal report;
- assigned-order details read;
- purchase-item submission against a random nonexistent assignment.

All ten rejected the ordinary account as expected. The exact test is stored at `supabase/tests/nexora_delivery_authorization_negative_smoke.sql` on the development branch. The test used random nonexistent resource identifiers, inserted no rows, and rolled back. This validates one negative ordinary-user path; it does not establish every owner/staff/courier/customer positive and negative permission path, nor a real PostgREST two-session API test.

Rate-limit work remains blocked on validating a trustworthy client identity at the hosted ingress. Supabase documentation lists `cf-connecting-ip` and `x-real-ip` among headers captured in API Gateway logs, but this is not proof that the Edge Function receives an authoritative, unspoofable value. No client-provided forwarding header will be trusted without a controlled ingress verification. No rate-limiting migration, endpoint switch, or production deployment was made.

## Live broadcast session isolation — 2026-12-31

Executed `supabase/tests/nexora_live_session_host_isolation_verification.sql` against the production database inside a transaction that was rolled back:
- a second authenticated user could not end the first host's session;
- the same user could end their own session;
- ending that user's session did not affect the other host's live session;
- a post-test query confirmed zero synthetic sessions remained.

This confirms the session-specific host predicate for the tested `nexora_live_end` path. It does not validate WebRTC/media transport, concurrent race behavior, or every live-session mutation RPC.

The live-session isolation test was expanded to cover all four host-scoped actions: `nexora_live_end`, `nexora_live_block_user`, `nexora_live_demote_guest`, and `nexora_live_invite_guest`. The expanded exact test was rerun successfully in a rollback-only transaction. The non-host's attempts to end/block/demote/invite in another host's session were rejected; the host could end their own session; the other host's session remained live. A post-test query confirmed zero synthetic test sessions remained. GitHub Actions run `53024293372` was queued for the test-file commit; its final result must be checked separately. This is SQL claim-context verification, not a real-time multi-client/WebRTC test.

- GitHub Actions run `53024293372` for commit `45a1fe5a91ac8012966288579b36970fff7d0bac` completed successfully; the frontend scripts/assets validation job passed. Note: this workflow does not execute SQL; the SQL behavioral test was executed separately through the Supabase SQL connection.

## Marketplace public-store contact privacy check — 2026-12-31

Reviewed the deployed definition of `nexora_marketplace_public_stores()`. Although its return schema includes a `whatsapp_phone` column for compatibility, the function explicitly returns `NULL::text` for that field, so visitor listings do not receive merchant phone numbers from this RPC. Live privilege check: `anon` cannot EXECUTE; `authenticated` can. Current active-store count is zero, so there were no active store rows to validate end-to-end. This confirms the RPC's phone masking, not every other marketplace endpoint or direct table policy.
