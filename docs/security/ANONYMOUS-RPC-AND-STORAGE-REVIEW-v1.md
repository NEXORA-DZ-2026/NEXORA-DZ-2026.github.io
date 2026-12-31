# NEXORA — Anonymous RPC and Storage Security Review v1

**Assessment date:** 2026-12-31  
**Target:** Supabase project `axobukkkzamsejlemzhn`  
**Scope:** Read-only review of anonymous SECURITY DEFINER functions, storage bucket visibility, storage object policies, and selected media references.

## 1. Anonymous SECURITY DEFINER RPCs

Five public-schema SECURITY DEFINER functions are executable by `anon`. Supabase flags these as warnings because they cross the database privilege boundary. Their presence is not automatically a vulnerability; each needs a deliberate public API justification.

| Function | Observed behavior | Review |
|---|---|---|
| `nexora_public_submit_recipient_baridimob_payment(text,text)` | Validates an NX tracking-code format, order state, BaridiMob payment method, recipient-as-fee-payer, and payment state; changes payment to pending verification and notifies owner/authorized staff; returns boolean. | Intentional public payment-submission flow appears plausible. Tracking code is a bearer secret (96-bit hex token). Add rate limits and audit/abuse monitoring at the edge. |
| `nexora_public_track_delivery_parcel(text)` | Returns tracking code, status, payment method/status, created/updated timestamps; excludes customer identity, phone, and address. | Intentional public tracking endpoint; code format is 96-bit. Add rate limiting. |
| `nexora_public_track_merchant_parcel(text)` | Returns parcel status, payment method/status, fee payer and service fee; excludes customer identity, phone, and address. | Intentional public tracking endpoint; code format is 96-bit. Consider whether fee amount is appropriate to disclose to any holder of the tracking code. Add rate limiting. |
| `nexora_public_track_purchase(text)` | Returns a limited purchase/transport tracking payload and event timeline; no customer phone/address/name. Accepts both NX 96-bit and legacy NXP 64-bit token formats. | Keep response minimized. Migrate legacy 64-bit codes to 96-bit or stronger; add rate limiting and generic not-found behavior. |
| `nexora_record_app_install(uuid,text)` | Accepts anonymous install UUID and platform, inserts once per unique install ID, and returns whether it was new. | Low-risk telemetry shape, but unlimited unique UUIDs can pollute analytics. Add edge rate limiting/abuse controls and retention rules. |

All five inspected functions use an empty fixed `search_path`. The public payment/tracking functions do not return customer PII in their declared return payloads. This was a source/catalog review, not a live abuse or brute-force test.

Additional authenticated SECURITY DEFINER functions reviewed by name include owner-only courier approval/assignment, courier status updates, delivery settings, page-admin grants, courier history, and staff reporting. Their inspected bodies include identity and role/ownership checks. A full per-function test matrix across all 126 authenticated SECURITY DEFINER functions remains outstanding.

## 2. Storage bucket visibility snapshot

| Bucket | Visibility | Objects at assessment |
|---|---:|---:|
| `music-library` | Public | 1 |
| `nexora-ad-creatives` | Public | 0 |
| `nexora-ad-payment-proofs` | Private | 0 |
| `nexora-delivery-files` | Private | 0 |
| `nexora-marketplace-products` | Public | 0 |
| `nexora-message-media` | Private | 0 |
| `nexora-stories` | Private | 5 |
| `public-media` | Public | 13 |

Public buckets bypass object download RLS for direct public URLs. Therefore, only intentionally public content belongs in those buckets. Private payment proofs, delivery attachments, message media, and visibility-controlled stories are in private buckets.

## 3. Storage policy review

Observed private-bucket policies are scoped by:
- Payment proof: uploader's user folder; owner read access.
- Delivery files: customer, assigned courier, owner, or staff with explicit customer-data/order/complaint permissions.
- Message media: uploader identity plus conversation membership.
- Stories: story visibility and expiry checks; own upload/delete paths.

Observed public-bucket use:
- Music library public read; admin-only upload/update/delete through the music-admin predicate.
- Marketplace product image public read; active merchants can write only their own merchant folder.
- Ad creatives are intentionally public campaign assets.
- Legacy `public-media` permits public download by bucket configuration. At assessment time, zero current post media references and zero story media references pointed to this bucket; one profile avatar did. This is only a snapshot of selected columns and does not prove every stored object is safe or referenced.

## 4. RLS gate interpretation correction

The 72 `nx_gate_*` and 4 `nexora_fcm_verified_gate_*` policies are all `RESTRICTIVE`. They are additional verification constraints (AND semantics), not broad permissive grants. Do not remove them. A read-only SQL regression check now asserts their restrictive mode and the FCM own-user policy.

## 5. Recommended next controls

1. Add edge-level rate limiting for public tracking, public payment submission, and anonymous app-install telemetry.
2. Retire legacy 64-bit NXP tracking codes after a safe migration to 96-bit or stronger random codes.
3. Keep private content out of public buckets; add a periodic audit that scans references to public buckets and flags non-public posts/stories.
4. Test object access using two synthetic accounts and anonymous sessions, including direct public URL behavior.
5. Complete the 126-function SECURITY DEFINER review with owner/customer/courier/staff/merchant/unverified negative tests.
6. Enable leaked-password protection and raise phone OTP length to at least 8 digits in Supabase Auth settings, then test recovery and signup flows.
7. Perform isolated backup/restore drills before claiming disaster-recovery readiness.

## Evidence and limitations

- Live catalog review of all five anonymous SECURITY DEFINER function bodies.
- Live bucket metadata snapshot and storage object policy review.
- Selected media-reference counts: zero post/story references to `public-media`, one profile avatar reference.
- No private object contents, customer messages, or personal media were downloaded or inspected.
- No brute-force, penetration, cross-account API, or restore test was performed.


## 6. Follow-up catalog verification (2026-12-31)

A second live catalog pass checked permissive policies whose `USING` or `WITH CHECK` expression is literally `true`, and separately checked permissive `UPDATE`/`ALL` policies for a missing `WITH CHECK` clause.

- Exactly three permissive unconditional `SELECT` policies were returned: `nexora_ad_pricing`, `nexora_ad_settings`, and `nexora_marketplace_product_reactions`.
- The first two expose configuration/pricing rows to signed-in users and appear consistent with public app configuration use; retain pending a column-level product review.
- `nexora_marketplace_product_reactions` exposes every reaction row to every authenticated account, including reactions for unavailable products or inactive merchants. The current table counts were zero reactions, zero products, and zero merchants; therefore no existing reaction records were present at the time of this check, but the policy would apply to future records.
- No permissive `UPDATE` or `ALL` policy with a missing `WITH CHECK` clause was found in `public`.
- The reaction table's INSERT and DELETE policies are user-scoped; its UPDATE policy has both ownership `USING` and `WITH CHECK` expressions. The merchant/product SELECT policies inspected were scoped to active products/merchants, merchant ownership, or the NEXORA owner.
- The previously prepared migration `20261231180000_scope_marketplace_reaction_reads.sql` is still development-branch work only. A rollback-only structural check passed earlier; it has not been applied to production. No production policy was changed by this follow-up.

### Decision

Keep the marketplace-reaction policy as a documented privacy issue until the prepared migration receives cross-account API tests and explicit approval for production deployment. Do not remove the 76 restrictive verification gates. This follow-up remains a catalog/policy-structure review, not a two-account runtime authorization test.


## 7. Public RPC abuse-control and advisor recheck (2026-12-31)

A catalog scan of the five anonymous SECURITY DEFINER RPC bodies found no recognizable rate-limit/throttle implementation markers. This is not proof that no upstream gateway/WAF rate limit exists; the edge/network layer was not fully traced in this check. Treat rate limiting as **unverified and required**, not as implemented.

The current Supabase security advisor recheck reports:
- 5 anonymous-callable SECURITY DEFINER functions (the five listed above).
- 126 authenticated-callable SECURITY DEFINER functions; these require a deliberate inventory and role-negative test plan, not blanket revocation because many are application RPCs.
- 7 RLS-enabled tables with no policies: `private.nexora_signup_verifications`, `public.nexora_ad_event_dedup`, `public.nexora_ai_image_usage`, `public.nexora_ai_model_registry`, `public.nexora_app_installations`, `public.nexora_platform_settings`, and `public.nexora_video_sources`. RLS with no policies is fail-closed for ordinary roles, but grants and service-role access still need separate review.
- Auth warnings remain: phone OTP length below 8 digits and leaked-password protection disabled. These settings were not changed.

The five public RPC function definitions were rechecked for fixed empty `search_path`; all five remain `SECURITY DEFINER` and intentionally executable by `anon`. Do not revoke these blindly: that would break public tracking/payment submission/install telemetry. Add tested edge-level abuse controls and migrate legacy NXP tokens before considering any interface change.


### No-policy table privilege check

A live privilege check of the seven RLS-enabled/no-policy tables found no direct `SELECT`, `INSERT`, or `UPDATE` table grants to either `anon` or `authenticated` for any of them. This supports the fail-closed interpretation for these roles. It does not inspect every possible indirect path (for example, SECURITY DEFINER functions or service-role access); those remain separately controlled and reviewed.


## 8. Privileged RPC negative authorization smoke test (2026-12-31)

A live SQL DO-block test set a synthetic, verified, non-owner JWT claim context and invoked five sensitive SECURITY DEFINER RPCs. All five rejected the caller before mutation: owner-only geo settings, owner-only courier assignment, owner-only courier approval, staff/owner courier activation, and staff/owner BaridiMob verification. The SQL test file is committed at `supabase/tests/nexora_security_definer_negative_auth_smoke.sql`.

**Scope limitation:** this test exercised function-level auth.uid()/JWT authorization branches from a privileged SQL session. It did not authenticate through PostgREST as two real accounts, did not validate grants/RLS at the HTTP boundary, and did not test authorized owner/staff success paths. It is a useful negative smoke test, not a complete authorization matrix or penetration test.


## 9. Authenticated SECURITY DEFINER first-pass classification (2026-12-31)

A catalog pass found 126 SECURITY DEFINER functions executable by `authenticated`; 118 definitions contain a direct `auth.uid()` reference and 8 do not. The eight were individually inventoried:

- `nexora_delivery_public_settings`, `nexora_geo_access_settings`, `nexora_get_member_discovery_setting`: read-only singleton configuration getters.
- `nexora_marketplace_public_stores`: public storefront listing; the inspected function explicitly returns `NULL` for `whatsapp_phone` rather than exposing the merchant phone field.
- `nexora_public_track_delivery_parcel`, `nexora_public_track_merchant_parcel`: bearer-code tracking functions with minimized response fields.
- `nexora_record_app_install`: anonymous-style installation telemetry insert; unique install UUID prevents duplicate IDs but not unlimited distinct-ID pollution.
- `nexora_is_delivery_owner_profile(p_user_id)`: boolean owner-profile helper, executable by authenticated but not anon; it is called by `nexora_can_view_profile`. It accepts an arbitrary UUID and can reveal whether that UUID is the configured owner. This is a limited identity-enumeration signal; consider replacing with a no-argument current-user predicate if no caller genuinely needs arbitrary-user checks, after tracing every caller and testing profile visibility.

This classification is only a first pass based on function definitions and grants. It does not prove all 126 functions are safe; 118 functions with `auth.uid()` still require review of the actual role/ownership predicates and cross-account behavior.
