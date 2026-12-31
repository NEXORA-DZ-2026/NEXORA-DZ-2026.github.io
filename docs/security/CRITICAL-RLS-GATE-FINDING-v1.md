# Critical RLS finding — permissive verification gate policies

**Date:** 2026-12-31  
**Project:** NEXORA Supabase `axobukkkzamsejlemzhn`  
**Status:** Confirmed by live catalog inspection; remediation migration prepared on development branch only. Not yet applied to production.

## Finding

The live public schema contains:
- 72 policies named `nx_gate_*`.
- 4 policies named `nexora_fcm_verified_gate_*`.
- They affect 68 public tables.

These policies use a broad condition equivalent to:

```sql
coalesce((auth.jwt()->'app_metadata'->>'nexora_verified')::boolean, false)
OR auth.uid() = '<owner-id>'
```

PostgreSQL combines permissive policies with OR. Therefore, a verified authenticated user can satisfy the gate policy for every row in the affected table, even when a separate table-specific policy is correctly limited to the row owner, conversation member, courier, merchant, or authorized staff. This defeats the intended row-level boundary.

The same defect is present in the FCM device-token policies. The table also has an owner-scoped `Users manage their own FCM tokens` policy, but the additional broad gate policies widen access because permissive policies are OR-combined.

## Impacted data classes

The affected tables include private conversations and messages, friend/follow relationships, groups, notifications, posts/stories, owner and advertising records, delivery orders and customer details, courier assignments/locations/payouts, marketplace orders, private job applicant/employer data, live session data, page administration, and device tokens.

This is a policy-level exposure finding. The catalog inspection does not prove that any user exploited it or that private records were actually read.

## Prepared remediation

Migration `202612310002_remove_permissive_verification_gate_policies.sql` removes only the 76 known generated broad gate policies. It preserves the existing table-specific policies and the FCM owner-only policy. It does not delete rows or change table grants.

Five tables had no other public RLS policy besides a generated gate:
- `commandes`
- `nexora_delivery_order_receipts`
- `nexora_owner_expenses`
- `nexora_password_recovery_requests`
- `nexora_user_presence`

Catalog grants showed no direct anon/authenticated SELECT/INSERT/UPDATE/DELETE grants on these five tables; the relevant access is server-side/service-role only. This must be rechecked immediately before applying the migration.

## Rollout safety

- Migration has a hard expected-count guard (76); if the live catalog differs, it aborts.
- Apply first to an isolated database clone and run all RLS and critical-flow tests.
- Test cross-account denial for messages, conversations, notifications, posts, stories, delivery orders, courier data, marketplace orders, jobs, and FCM tokens.
- Test owner, staff, courier, merchant, customer, and unverified-user legitimate flows.
- Only after the isolated tests pass should the owner approve production application.
- Re-run Supabase Security Issues and the post-migration SQL verification.

## Evidence and limits

The finding is based on live `pg_policies` definitions and PostgreSQL's permissive-policy OR semantics. No exploit payload was run and no customer data was queried. No production policy was changed in this assessment.
