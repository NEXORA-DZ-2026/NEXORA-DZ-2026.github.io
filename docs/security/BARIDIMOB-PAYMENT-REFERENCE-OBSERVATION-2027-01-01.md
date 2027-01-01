# BaridiMob payment-reference live observation — 2027-01-01

**Target:** live Supabase project `axobukkkzamsejlemzhn`  
**Method:** read-only aggregate query and PostgreSQL index-catalog inspection.  
**Safety boundary:** no payment references, customer rows, or other payment data were selected; no RPC was invoked; no schema, data, grants, or settings were changed.

## Results

- The aggregate query found **0 rows with a non-empty `payment_reference`** in `public.nexora_delivery_orders` at the observation time.
- Consequently, it found **0 duplicate-reference groups** in the current order table snapshot.
- A catalog query for indexes on `public.nexora_delivery_orders` whose definition references `payment_reference` returned **no indexes**.

## Interpretation

This snapshot does **not** show historical duplicate payment references. It also does not close the control gap: the anonymous-capable recipient payment RPC accepts a caller-supplied reference and does not check that the same reference is already recorded on another order. With no index on the column, the database does not enforce cross-order uniqueness.

Do not add a global unique constraint automatically. First confirm the official BaridiMob reference format and whether references are globally unique, unique per sender, or reusable after a time window. Then decide on normalization, staff-side duplicate warnings, idempotency, abuse throttling, and whether a partial/normalized uniqueness rule is safe. Existing production data must be rechecked immediately before any migration.

## Next verification

- Inspect trusted edge/WAF controls for per-IP and per-tracking-code rate limits.
- Build isolated tests for duplicate reference reuse across two orders, concurrent submissions, whitespace/case normalization, and legitimate repeated-reference behavior.
- Add an owner/staff review warning before enforcing a database uniqueness rule.
- Re-run the aggregate and index checks after any approved remediation.

**Status:** observation only; remediation not applied; production remains unchanged.
