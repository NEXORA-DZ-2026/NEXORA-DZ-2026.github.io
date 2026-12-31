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


## Follow-up verification — 2026-12-31
- Confirmed `anon` cannot EXECUTE this predicate; `authenticated` can.
- GitHub Actions validation run `53022800536` completed successfully; its `validate` job and frontend script/assets validation step passed.
- Replayed the marketplace reaction SELECT-policy migration and its structural assertions inside a transaction, then rolled the transaction back. Assertions completed without exception.
- Re-queried production after rollback: the original broad policy `Marketplace reactions visible USING (true)` remains. This confirms the test did not alter production.
- No two-account behavioral/API test has been performed. The migration is still not applied to production.


## Proposed hardening candidate — 2026-12-31
- Scanned the active development-branch `index.html`: one frontend call site uses this predicate to label the other participant in a conversation as "NEXORA".
- Read-only production scan found no other public SQL function, RLS policy, or public view references.
- Added candidate migration `supabase/migrations/20261231190000_harden_owner_profile_predicate.sql` to require authentication and a shared non-group conversation with the target owner profile.
- Added rollback-safe test `supabase/tests/nexora_owner_profile_predicate_verification.sql`.
- Executed the candidate function replacement and structural assertions in a production transaction; the test completed without exception and the transaction was rolled back.
- Post-rollback catalog check: production does not contain the new `conversation_members` scope; `anon` still cannot execute and `authenticated` still can. No production change persisted.
- Two-account positive/negative API behavior remains untested. Candidate must remain branch-only until isolated two-account tests and app compatibility checks pass.

- Executed existing `supabase/tests/nexora_security_definer_negative_auth_smoke.sql` inside a transaction followed by rollback. The five synthetic non-owner calls (geo settings, courier assignment, courier approval, courier activation, and BaridiMob verification) all rejected without an exception escaping the test block. This is a claim-context SQL smoke test, not a full PostgREST two-account test.

- Expanded `supabase/tests/nexora_owner_profile_predicate_verification.sql` into a behavioral test using existing identities and synthetic conversation rows: arbitrary UUID probe => false; direct one-to-one conversation with the owner => true; group-only target => false.
- Executed the exact updated test against production inside its own transaction. It completed without exception and rolled back all synthetic rows and the candidate function replacement.
- Post-test read-only check confirmed the candidate function did not persist, no synthetic test conversations remained, anon EXECUTE remained false, and authenticated EXECUTE remained true.
- This is stronger than a structural-only check, but it remains a SQL claim-context test, not a full PostgREST/API test with separately authenticated browser sessions.

- Follow-up behavioral test now covers the previously missing group-only case correctly: a second non-owner identity shares a group with the owner but has no direct one-to-one conversation; the predicate must return false. The test also verifies an unrelated caller gets false and a direct one-to-one participant gets true.
- Exact updated SQL test executed successfully against production inside BEGIN/ROLLBACK. Post-rollback verification: candidate definition absent from production, no synthetic conversation rows remain, and anon EXECUTE remains false.
- GitHub Actions run `53023696588` for commit `5ffa2183d0d6b028c7d4c91492ad822bfbf6b7d8` completed successfully; frontend/static validation job passed. This workflow does not execute the SQL test; the SQL test was run separately through the Supabase SQL connection.
- The candidate migration remains branch-only. No production migration was applied and no merge to main occurred.
