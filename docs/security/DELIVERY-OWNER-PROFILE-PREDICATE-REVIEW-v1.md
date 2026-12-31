# Delivery owner profile predicate review — 2026-12-31

## Scope
Read-only production catalog inspection of `public.nexora_is_delivery_owner_profile(uuid)`.

## Observed definition
The function is SQL, STABLE, SECURITY DEFINER, and pins an empty search_path. It returns whether the supplied UUID matches the singleton delivery-owner row:

```sql
select exists (
  select 1
  from public.nexora_delivery_owner
  where singleton_id = true
    and owner_user_id = p_user_id
);
```

## Security assessment
- The function is callable by authenticated clients according to the production privilege catalog.
- Because the caller supplies an arbitrary UUID, an authenticated caller may be able to test candidate UUIDs and learn a one-bit owner-profile predicate.
- The function does not return owner contact details or the owner UUID directly.
- This is a limited identity-enumeration/privacy concern, not evidence of direct table disclosure.
- Empty fixed search_path is a positive hardening property.

## Why no production change was made
This helper may be referenced by application authorization checks, profile rendering, or other database routines. Revoking EXECUTE or changing its semantics without tracing all SQL and client call sites could break legitimate owner/profile behavior. Catalog dependency inspection did not produce a reliable complete call-site map. Therefore no revoke, replacement, or production migration was attempted.

## Required safe follow-up
1. Search all repository SQL, frontend code, RPCs, views, triggers, and RLS expressions for this function.
2. Separate internal authorization use from client-facing profile presentation.
3. If only owner-self checks are required, replace client-callable arbitrary-target predicate with a no-argument self predicate using `auth.uid()`.
4. If profile visibility requires an owner badge, expose only the minimum public presentation field through an intentional profile view/RPC, not a generic identity oracle.
5. Add two-account negative tests before deployment.

## Verification performed
- Read production `pg_get_functiondef` and EXECUTE privileges.
- Read production policy definitions for marketplace reactions.
- No production schema, policy, function, or data was changed.
