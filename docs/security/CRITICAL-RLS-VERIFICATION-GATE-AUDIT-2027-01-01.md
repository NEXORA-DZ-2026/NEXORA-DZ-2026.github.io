# Critical RLS gate-policy audit — 2027-01-01

**Target:** live Supabase project `axobukkkzamsejlemzhn`  
**Method:** read-only inspection of `pg_policies` and SECURITY DEFINER function definitions.  
**No changes:** no policy, table, grant, row, Auth setting, or production object was modified.

## Finding: verification gates are permissive access policies, not merely verification gates

Catalog query results:

- 72 policies named `nx_gate_*` exist across 67 public tables.
- 65 of those policies use command `ALL`.
- Their common USING and WITH CHECK expressions are effectively:
  `COALESCE((auth.jwt()->'app_metadata'->>'nexora_verified')::boolean, false) OR (auth.uid() = <owner UUID>)`.
- PostgreSQL permissive policies are combined with OR. An `ALL` policy whose predicate is true for any verified user can therefore widen access beyond row-specific policies on the same table. It is not a harmless additive login gate.

## Confirmed high-risk affected areas

The read-only catalog includes this pattern on tables for:

- `messages`, `conversation_members`, and `conversations`
- `stories`, `story_reactions`, and `story_views`
- `friend_requests`, `user_blocks`, and `follows`
- `nexora_delivery_orders`, `nexora_delivery_messages`, and `nexora_delivery_courier_locations`
- `nexora_marketplace_orders`
- `nexora_jobs_employer_private`
- `nexora_owner_expenses`
- `nexora_aqdili_owner_cards`
- `nexora_pages` and `nexora_page_admins`
- `posts` and other social/live tables.

The story-specific SELECT policy additionally calls `nexora_can_view_story`, but the broad `nx_gate_*` ALL policy means the SELECT policy is not the only permissive path. The helper itself also does not currently enforce friends/private visibility; it permits own stories, public stories, and a hard-coded owner exception.

## Impact assessment

**Severity: Critical pending controlled reproduction.** The policy definitions establish a broad authorization bypass path for any JWT with `app_metadata.nexora_verified=true` on the affected `ALL` policies. The actual rows and operations reachable depend on table grants, other policy modes, triggers, constraints, and the live JWT claims. No cross-account data was read and no destructive operation was attempted.

## Required safe remediation plan

1. Freeze production policy edits until the complete set of policies, table grants, triggers, and application call paths is mapped.
2. In a disposable PostgreSQL/Supabase-compatible test database, create two synthetic users and representative private rows for messages, delivery, jobs, owner finance, pages, stories, and friend relationships.
3. Reproduce SELECT, INSERT, UPDATE, and DELETE using a verified non-owner JWT; record exact allowed/denied outcomes.
4. Replace broad `nx_gate_*` policies with operation-specific verification checks that are combined with row ownership/membership/role constraints in the same policy predicate, or use restrictive policies where appropriate after testing. Do not simply drop gates globally.
5. Add regression tests proving one verified account cannot read or mutate another account's private rows, conversations, orders, private employer details, owner-only records, courier locations, or page administration.
6. Deploy only through a reviewed, staged migration with rollback and immediate post-deployment tests.

## Status

- Live database: read-only inspection only.
- Controlled reproduction: not yet run.
- Production fix: not applied.
- PR #60: documentation only; remains draft and unmerged.
