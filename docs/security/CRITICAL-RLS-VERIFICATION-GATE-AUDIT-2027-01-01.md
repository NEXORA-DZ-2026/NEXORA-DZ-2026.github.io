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

## Controlled synthetic reproduction — 2027-01-01

- Added `server/security/test-rls-gate-policies.sql` and a dedicated PostgreSQL 17 CI job.
- The fixture uses two synthetic account UUIDs and a disposable table only; it does not connect to the live Supabase project.
- The test reproduced the permissive-policy composition: account A, with the synthetic `app_metadata.nexora_verified=true` claim, could see both rows and update account B's row when the broad `FOR ALL` gate was present.
- The test then replaced that broad gate with operation-specific predicates that also require `owner_id = auth.uid()`. Account A could see only its own row, could not update account B's row, and could still update its own row.
- GitHub Actions run `53077444894` completed successfully on commit `8c78ec99a6dd036bc3429c0b43e25c046e708e66`; the new `postgres-rls-policy-regression` job passed, as did the existing Core Server, PostgreSQL session integration, Auth restore rehearsal, backup CLI, encryption, NEXORA validation, and Cloudflare build checks.
- This confirms the PostgreSQL policy-composition risk and validates the narrow predicate pattern in a synthetic fixture. It does **not** prove every live table is exploitable or that this fixture is a complete Supabase environment. Production table grants, policies, triggers, helper functions, RPC paths, and JWT issuance still require table-by-table review.
- No production policy, grant, row, Auth setting, Storage object, DNS record, or deployment was changed. No fix has been applied to live Supabase.

## Follow-up catalog verification and correction — 2027-01-01

A subsequent direct aggregate query against the current live `pg_policies` catalog found:

- 72 `nx_gate_*` policies across 67 public tables.
- **All 72 are `RESTRICTIVE`; zero are `PERMISSIVE`.**
- 65 use command `ALL`.
- One gate (`post_shares`) has `COALESCE(..., true)`, which makes its verification term default to true when the claim is absent/null. Its restrictive status still means it is ANDed with permissive row-access policies; this is a verification-gate weakness, not evidence that it independently grants rows.

**Correction to the initial finding:** the earlier statement that 65 live `nx_gate_*` policies were permissive and could OR-bypass row-specific policies was incorrect. The live catalog now directly shows restrictive gates. Therefore, the synthetic CI fixture demonstrates the danger of a *hypothetical permissive* gate and validates a row-scoped predicate pattern; it does not reproduce the current live policy mode. The earlier severity/impact wording must not be read as proof of a live cross-account RLS bypass.

The remaining work is to verify the restrictive gates' exact interaction with each table's permissive policies, review the exceptional default-true gate, and inspect effective grants (including inherited role grants), views, and SECURITY DEFINER/RPC paths. No live data access test or write attempt was made. No production change was made.

## Effective table ACL follow-up — 2027-01-01

A separate read-only inspection of `pg_class.relacl` and effective privilege checks found explicit table ACL entries, not merely an RLS-policy artifact:

- `anon` has `TRUNCATE` on 50 public tables and `SELECT` on 2.
- `authenticated` has `TRUNCATE` on 58 public tables, `SELECT` on 81, `INSERT` on 54, `UPDATE` on 35, and `DELETE` on 39.
- Sampled ACL strings include `anon=Dxtm` on `messages`, `posts`, and `profiles`; `authenticated=ardDxtm` on `messages` and `posts`. These ACL letters include TRUNCATE, TRIGGER, REFERENCES and (on current PostgreSQL) MAINTAIN in addition to row DML.
- The `anon` and `authenticated` roles are NOLOGIN and do not have BYPASSRLS. Their membership flags were inspected; neither is a member of the other.

**Risk interpretation:** PostgreSQL TRUNCATE does not apply row-level security, so these are unnecessarily broad database privileges and must be reviewed. However, this catalog inspection alone does not demonstrate that a browser client can execute TRUNCATE through the Supabase Data API; PostgREST's ordinary table endpoints do not provide a raw TRUNCATE operation. No truncate, delete-all, or other write was attempted. Treat this as a high-priority least-privilege ACL finding, with practical reachability dependent on exposed SQL/RPC/connection paths.

Recommended next step: map the origin of these ACLs (including `pg_default_acl` and grants) and inspect all exposed SECURITY DEFINER functions / RPCs for any path that could invoke privileged DDL or truncate operations. Do not issue blanket REVOKE statements until function dependencies and intended service-role workflows are mapped. No production ACL was changed.

### Default ACL origin and exposed privileged-function scan

- `pg_default_acl` contains default table privileges for both `postgres` and `supabase_admin` in `public` that include `TRUNCATE`, `TRIGGER`, and `REFERENCES` for `anon` and `authenticated` (alongside other role-specific grants). This explains why the broad ACLs appear repeatedly on tables; the default ACL affects newly created tables for those owners.
- A catalog scan of `public` SECURITY DEFINER functions executable by `anon` or `authenticated`, searching their definitions for `TRUNCATE`, dynamic `EXECUTE`, or `format(`, returned no matches. This is a bounded text scan, not proof that no indirect or obfuscated privileged path exists.
- No SQL execution as `anon` or `authenticated` was attempted. No privilege was revoked and no default ACL was changed. Any cleanup must be staged after confirming Supabase platform dependencies and testing new-table defaults.


## Exposed views and SECURITY DEFINER/RPC follow-up — 2027-01-01

A further read-only catalog pass inspected exposed views and SECURITY DEFINER functions in `public` and `private`:

- Three client-readable views were found: `public.nexora_ai_eval_dashboard`, `public.nexora_ai_model_readiness`, and `public.nexora_chat_messages_safe`. All three have `security_invoker=true`, so their underlying access is evaluated with the invoking user's privileges. Their view definitions and underlying table policies still need a column-by-column privacy review.
- The catalog returned a large set of SECURITY DEFINER functions executable by `authenticated`, plus five callable by `anon`: `nexora_public_submit_recipient_baridimob_payment`, `nexora_public_track_delivery_parcel`, `nexora_public_track_merchant_parcel`, `nexora_public_track_purchase`, and `nexora_record_app_install`.
- The public tracking functions accept tracking codes matching high-entropy hexadecimal formats and return limited order status/payment metadata and (for purchase tracking) selected event timestamps. They do not return customer names, phone numbers, or delivery addresses in the inspected definitions. This is intentional public-by-code access, but should be rate-limited and monitored against enumeration/abuse.
- The anonymous recipient-payment RPC locks the matched order, validates its tracking-code format, eligible status, BaridiMob method, recipient-pays condition, and payment state before recording a pending reference and notifying owner/authorized staff. It does not enforce cross-order uniqueness of the submitted payment reference; prior read-only data inspection found no existing non-empty references or duplicate groups. Confirm BaridiMob reference semantics before introducing a uniqueness rule.
- `nexora_record_app_install` accepts a caller-supplied UUID and platform and inserts it with conflict-ignore. No authentication, per-IP/user rate limit, or attestation check appears in its function body; this creates a potential anonymous install-counter pollution/DoS vector. No abuse test was performed.
- The most important privacy issue found in this pass is `public.nexora_can_view_story`: its current body permits the hard-coded owner, the story owner, or any authenticated user when `p_visibility='public'`. It does not enforce accepted-friend visibility for `friends` stories, nor a private/audience-restricted branch. Any story SELECT policy relying on this helper may therefore fail to enforce the intended friends/private story audience. This is a confirmed helper-logic defect from the live function definition; actual exposure still depends on each table's effective permissive/restrictive policies and grants. No story rows were read and no cross-account access was attempted.
- `nexora_profile_details` checks authentication and `nexora_can_view_profile`, then applies per-field visibility flags. `nexora_delivery_courier_history` requires owner or active staff with history permission before returning history; its optional courier ID filter is therefore scoped behind that role check. `nexora_courier_get_assigned_order_details` filters results to assignments belonging to the caller's active courier record.
- The inspected owner-only RPCs `nexora_owner_private_summary`, `nexora_owner_verified_members`, `nexora_owner_view_delivery_complaints`, and `nexora_owner_view_live_courier_locations` contain explicit owner or owner/permission checks. These are source-level observations, not adversarial runtime tests.

### Required follow-up

1. Correct `nexora_can_view_story` in an isolated migration/test first: explicitly model owner, public, accepted-friends, and private visibility, with owner exception handled deliberately.
2. Add two-user RLS/RPC regression tests for story reads and ensure the policy predicate cannot be bypassed through another permissive policy.
3. Add rate limiting/abuse controls to anonymous tracking and install-registration endpoints; consider server-side install attestation before counting installs.
4. Review all remaining SECURITY DEFINER function bodies, not only the selected high-impact subset, and test each sensitive RPC with owner, authorized staff, unrelated authenticated user, and anonymous identities.
5. Review the three invoker views' SQL definitions and verify that exposed columns are safe for their intended audience.

No production function, view, policy, grant, row, Auth setting, or Storage object was changed. No live RPC was invoked for a write, no user data was queried, and no cross-account access test was performed.


## Story visibility regression and expanded exposed-object inventory — 2027-01-01

- Added a synthetic PostgreSQL regression to `server/security/test-rls-gate-policies.sql`. It checks that an authenticated owner can see their own private story; an authenticated unrelated user can see a public story; an accepted friend can see a friends-only story; and an unaccepted relationship or unrelated viewer cannot see friends-only/private stories.
- This fixture tests the intended audience semantics in an isolated database. It does **not** alter or directly execute the live `nexora_can_view_story` function, and it does not yet prove that every live story query is protected by the corrected helper. A separate migration and live rollout remain blocked pending review and approval.
- The PR-head GitHub Actions run `53146886495` was observed running, with the `postgres-rls-policy-regression` job in progress. No final result is claimed in this report yet.

### Expanded catalog inventory

A catalog-wide read-only inventory found 152 public SECURITY DEFINER functions: 5 executable by `anon` and 128 executable by `authenticated`. A bounded text scan of the client-executable definitions found zero matches for selected dangerous patterns (dynamic `EXECUTE`, `format(`, dblink, large-object import, COPY, TRUNCATE, and server-file read helpers). This scan is only a heuristic and cannot establish safety; 120 definitions contain at least one recognizable authorization marker, while the remaining definitions require manual classification rather than being assumed unsafe or safe.

Three public views are readable by authenticated users, and all three have `security_invoker=true`:
- `nexora_ai_eval_dashboard` exposes evaluation run metadata, metrics, and pass/fail counts from `nexora_ai_eval_runs`.
- `nexora_ai_model_readiness` exposes model registry/readiness metadata and evaluation summary fields.
- `nexora_chat_messages_safe` exposes message content and conversation IDs from `messages`, plus a sender label and own-message flag.

Because these views use invoker security, the underlying table grants and RLS remain decisive. The chat view therefore depends on the live `messages` table policies to prevent cross-conversation reads. The two AI views require explicit review of the underlying registry/evaluation table grants and policies, plus a decision about whether model evaluation metadata is intended for every authenticated member. No rows were selected from these views.

No production function, view, policy, grant, row, Auth setting, or Storage object was changed. No live user content was read, and no cross-account test was attempted.
