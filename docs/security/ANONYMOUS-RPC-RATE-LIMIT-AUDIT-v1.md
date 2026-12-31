# Anonymous RPC abuse-resistance audit — 2026-12-31

## Production facts observed
The five SECURITY DEFINER RPCs executable by `anon` are:
- `nexora_public_submit_recipient_baridimob_payment(text,text)`
- `nexora_public_track_delivery_parcel(text)`
- `nexora_public_track_merchant_parcel(text)`
- `nexora_public_track_purchase(text)`
- `nexora_record_app_install(uuid,text)`

All five inspected definitions pin `search_path TO ''`. Tracking functions validate token formats and return limited fields. The payment submission RPC validates the tracking token, order state, payment method, payer and reference, then records a pending verification and sends owner/staff notifications. Install telemetry deduplicates by install UUID.

## Rate limiting finding
The production catalog contains no public rate-limit table and no general rate-limit/throttle RPC. The only function whose name matches rate/limit/throttle is `nexora_customer_rate_courier`, which is a business rating operation, not request throttling. The five anonymous RPC definitions inspected contain no request-rate enforcement.

This is a confirmed missing database-layer control, not proof that no upstream CDN/WAF controls exist. Upstream controls were not observable in this database inspection.

## Risk and priorities
1. Tracking RPCs: repeated guesses can consume database/API capacity. Token entropy and strict format reduce practical guessing but do not replace throttling.
2. Recipient BaridiMob submission: repeated calls can create load and notification pressure; existing order-state checks prevent duplicate pending/paid submissions.
3. Install telemetry: callers can submit many distinct UUIDs; uniqueness only prevents duplicates of the same UUID and does not stop metric pollution.

## Safe implementation design — not deployed
Implement a private rate-limit ledger and a SECURITY DEFINER helper with:
- fixed, server-defined endpoint keys (never client-chosen arbitrary buckets);
- hashed caller network identity at the trusted edge, plus optional authenticated user UUID;
- fixed-window or token-bucket counters updated atomically;
- per-endpoint thresholds and short cooldowns;
- generic 429 responses that do not confirm whether a tracking code exists;
- retention/cleanup and bounded storage;
- no raw IP address persistence unless there is a documented legal/privacy basis;
- service-role-only access to ledger tables; no direct client table grants;
- tests for concurrent increments, window rollover, spoofed client headers, anonymous callers, and valid/invalid token response equivalence.

Suggested starting limits for load testing (not yet approved or active):
- parcel/purchase tracking: 30 requests / 5 minutes / trusted client key;
- merchant tracking: 30 / 5 minutes;
- payment submission: 5 / 10 minutes / trusted client key, plus existing per-order state guard;
- install telemetry: 10 / hour / trusted client key, plus UUID deduplication.

These values must be tuned against legitimate shared-IP/mobile-network traffic and abuse telemetry. Do not trust `X-Forwarded-For` supplied by arbitrary clients; use only headers set/overwritten by a trusted ingress.

## Security advisor snapshot
Supabase security advisor reported:
- 7 tables with RLS enabled and no policies (including private verification and internal/configuration/telemetry tables). This is an informational finding that should be checked against grants and intended server-only access; do not add permissive policies merely to silence it.
- 5 anonymous SECURITY DEFINER RPC warnings corresponding to the functions above. Their public availability appears intentional for tracking/payment/telemetry, but must be protected with rate limiting.
- 126 authenticated SECURITY DEFINER RPC warnings. These are inventory warnings, not individually confirmed vulnerabilities; authorization review and negative tests are required.
- Auth warnings: phone OTP length below 8 digits and leaked-password protection disabled. These settings were not changed.

## Verification boundaries
- Catalog/function definitions and Supabase advisor findings were inspected read-only.
- No rate-limit control was added or deployed.
- No production data or policies were changed.
- No live load/abuse test or two-account API test was performed.

## Follow-up implementation feasibility review (2026-12-31)

- Rechecked the live Supabase security issue feed: no findings at `critical` severity at the time of review. Warnings remain, including five intentionally anonymous SECURITY DEFINER RPCs, leaked-password protection disabled, phone OTP length below eight digits, and 126 authenticated SECURITY DEFINER functions requiring authorization review. The five anonymous RPC warnings are not automatically vulnerabilities; each endpoint is intentionally public and must be protected by its own authorization/input design.
- Rechecked deployed Edge Functions. The five public RPCs are still directly callable through PostgREST; there is no deployed dedicated rate-limit gateway for them.
- Supabase documentation confirms API Gateway logs may capture `cf-connecting-ip` and `x-real-ip`, but the available docs do not establish that an Edge Function can safely treat either header as authoritative for this project/request path. Do not trust caller-supplied `X-Forwarded-For`, `X-Real-IP`, or similar values without a verified trusted-proxy contract.
- Therefore no IP-based rate-limit migration or Edge Function was deployed. A database counter keyed only by a client-provided value would be spoofable; a single global counter could deny service to all customers. Both are rejected as unsafe shortcuts.
- Safe next implementation boundary: move only the public tracking/payment calls behind a dedicated Edge Function gateway; verify which gateway-injected client-IP header is trustworthy in this hosted project; use a private rate-limit store with atomic increments and hashed client keys; preserve the existing RPC authorization/business logic behind the gateway; then run real HTTP tests for threshold, reset window, spoofed-header resistance, valid customer flows, and owner/staff notification behavior. Only after those tests should frontend calls be switched.
- No production endpoint, schema, secret, or client route was changed by this feasibility review.
