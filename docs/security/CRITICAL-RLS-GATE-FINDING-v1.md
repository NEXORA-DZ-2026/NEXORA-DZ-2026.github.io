# RLS verification-gate review — corrected finding

**Date:** 2026-12-31  
**Project:** NEXORA Supabase `axobukkkzamsejlemzhn`  
**Status:** Read-only catalog finding corrected. No production changes were made.

## Correction

An earlier preliminary interpretation incorrectly treated the generated verification-gate policies as permissive. A subsequent direct catalog query checked `pg_policies.permissive` and showed that **all 76 are `RESTRICTIVE`**.

This changes the security interpretation materially:

- PostgreSQL combines permissive policies with OR.
- PostgreSQL combines restrictive policies with AND.
- Therefore these verification gates do not grant verified users access to every row. They add a verification condition on top of the table's permissive owner/member/role policies.
- The four `nexora_fcm_verified_gate_*` policies are also restrictive. The table additionally has an owner-scoped `Users manage their own FCM tokens` policy.

The earlier claim that these policies exposed private records was incorrect and is withdrawn. **Do not drop these policies.** Doing so could weaken the verification gate and allow unverified users to use table-specific policies.

## Verified catalog counts

- 72 policies named `nx_gate_*`.
- 4 policies named `nexora_fcm_verified_gate_*`.
- 76 total; all catalogued as `RESTRICTIVE`.
- They affect 68 public tables.
- The FCM table retains an owner-scoped `ALL` policy based on `auth.uid() = user_id`.

## Actions taken to prevent accidental weakening

- The proposed migration to remove the 76 policies was deleted from the development branch before application.
- The associated verification test was replaced with a read-only assertion that all 76 policies remain `RESTRICTIVE`.
- No production RLS policy, grant, or data was changed.

## Remaining work

This catalog classification is not a full authorization test. Continue with:
1. Review the actual permissive policies for each table and ensure they bind access to owner, participant, assigned courier, merchant, authorized staff, or intentionally public content.
2. Test cross-account reads and writes with two synthetic accounts in an isolated database.
3. Review all SECURITY DEFINER function bodies, especially the five anonymous RPCs and all owner/staff operations.
4. Audit Storage bucket visibility and object policies.
5. Test backup restoration and disaster recovery.

No penetration test or data-exfiltration test has been performed. This corrected review does not establish that the database is secure against all attacks.
