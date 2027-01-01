# NEXORA view and message access audit — 2027-01-01

## Scope and method

Read-only catalog inspection of the live Supabase project. No rows from messages, conversations, AI evaluation runs, or model registry were selected. No grants, policies, functions, settings, or user data were changed.

Reviewed the three authenticated-readable views:
- `public.nexora_chat_messages_safe`
- `public.nexora_ai_eval_dashboard`
- `public.nexora_ai_model_readiness`

Reviewed their base-table RLS state, applicable policies, selected table privileges, and the helper definitions used by message access.

## Findings

### Messages and safe chat view

- `public.messages` has RLS enabled.
- `anon` has no SELECT privilege; `authenticated` has SELECT privilege.
- The SELECT policy `nexora_messages_read_members` is permissive and scopes conversation messages through `nexora_is_conversation_member(conversation_id)`. Legacy rows without a conversation ID are scoped to sender or receiver.
- The additional `nx_gate_364c52a649f8` policy is RESTRICTIVE, not permissive. It requires the signed `app_metadata.nexora_verified` claim or the configured owner identity. It therefore narrows access in conjunction with the permissive membership policy; it does not create a broad OR grant.
- `nexora_is_conversation_member(uuid)` is SQL STABLE SECURITY DEFINER with an empty search_path and checks membership against `conversation_members` for `auth.uid()`.
- The safe view returns message content and conversation identifiers, but its security-invoker behavior means the underlying table grants and RLS remain decisive.
- Authenticated has no table-level UPDATE privilege on `messages`. The only observed column-level UPDATE privilege is `read_at`; no application-wide content or sender mutation privilege was observed in this catalog check.
- No user message content was read. No cross-account live API request was performed.

### AI evaluation dashboard

- `nexora_ai_eval_runs` has RLS enabled.
- `anon` has no SELECT privilege. `authenticated` has SELECT privilege.
- Its SELECT policy is owner-only, checking `auth.uid()` against the configured NEXORA owner UUID.
- The dashboard view exposes evaluation metadata and metrics, but relies on the base table's owner-only RLS.
- No evaluation rows were selected.

### AI model readiness

- `nexora_ai_model_registry` has RLS enabled.
- No SELECT privilege was observed for `anon` or `authenticated` on the base table, and no direct table policies were listed.
- The security-invoker readiness view therefore does not independently grant ordinary authenticated clients access to registry rows.
- No registry rows were selected.

## Regression verification

The isolated PostgreSQL 17 RLS regression test now includes story visibility semantics for owner, public, accepted-friend, unaccepted-friend, and unrelated viewers. PostgreSQL dollar-quote syntax was corrected in commit `f31f261c27d4728f396a1a36f96be7fb3c8862ed`.

GitHub Actions run `53147424689` completed successfully. All six jobs passed, including `postgres-rls-policy-regression`, `postgres-integration`, `core-server`, backup CLI compatibility, backup encryption round-trip, and Auth schema restore rehearsal.

The story test uses synthetic fixture tables and a synthetic helper function. It does not execute the live `nexora_can_view_story` function or prove live cross-account story isolation. The previously observed live story-helper defect remains a separate issue requiring a carefully scoped fix and live verification.

## Limitations and next work

- This is a bounded catalog review, not a complete audit of all 152 public SECURITY DEFINER functions or all application endpoints.
- Live API behavior with separate test accounts has not been verified.
- Review the live story helper and every effective policy on the stories table before changing anything.
- Continue classification of the remaining SECURITY DEFINER functions, including their EXECUTE grants, ownership, search_path, authorization checks, and data exposure.
- Do not infer that the platform is production-ready from these isolated checks.

## Change safety

This report records observations only. It makes no production database changes and does not authorize merging PR #60.


## Follow-up: live story visibility and policy audit (2027-01-01)

A second read-only inspection of the live Supabase catalog reviewed the exact definition of `public.nexora_can_view_story(uuid,text)`, all effective policies listed for `public.stories`, its constraints, the friend helper, and the related UI choices in the PR branch. No story rows were selected and no production objects or settings were changed.

### Live database facts

- `public.stories` has RLS enabled (but `FORCE ROW LEVEL SECURITY` is false); authenticated has SELECT/INSERT/UPDATE/DELETE grants, while anon has no SELECT grant.
- The permissive SELECT policy requires an unexpired story and either the caller owns the row or `nexora_can_view_story(user_id, visibility)` returns true.
- A separate RESTRICTIVE `nx_gate_*` policy requires the signed `app_metadata.nexora_verified` claim or the configured owner identity. This gate narrows access; it is not a permissive OR bypass.
- The live `nexora_can_view_story` function is SQL STABLE SECURITY DEFINER with an empty search_path. Its current logic allows the configured owner, the story owner, or a signed-in viewer when visibility is exactly `public`. It does not check an accepted friendship or a follower relationship.
- The live `stories_visibility_check` constraint accepts only `public` and `friends_followers`.
- The existing `nexora_are_friends(uuid,uuid)` helper checks an `accepted` row in `friend_requests`, and only returns true when the caller is one of the two supplied users. It is a possible building block for friend visibility, but it does not implement follower visibility.
- The `follows` table stores directional `follower_id` and `following_id` edges. Its insert policy permits a user to create their own follow edge. The current story helper does not consult this table.

### UI/database contract mismatch

The current branch's story audience selector exposes `public`, `friends_followers`, and `friends_only`, and displays a warning that friend/follower options need to be connected to relationship policies before adoption. The live database constraint does not accept `friends_only`. The UI warning is therefore appropriate; the option must not be treated as supported until a migration and server-side semantics are agreed and tested.

### Security and product conclusion

- There is no evidence from this catalog review that an unaccepted friend can read a private/friends story through the helper; the more immediate defect is that non-public audiences are not implemented by the helper and are therefore denied to ordinary viewers (except the owner path).
- Do not loosen the helper by simply returning true for `friends_followers`. That would expose stories to every signed-in viewer unless the accepted-friend and directional-follower predicates are checked explicitly.
- Product semantics remain unresolved for `friends_followers`: whether it means accepted friends only, any follower, or both accepted friends and followers. The existing UI label says both; the database has distinct relationship structures. This needs an explicit product decision before a migration.
- The `friends_only` UI value conflicts with the live CHECK constraint and needs either removal from the UI or a planned schema expansion with matching server-side enforcement.
- The synthetic regression fixture earlier in this report does not call the live helper; it is not evidence that live story visibility passes.

### Verification boundary

This was a read-only catalog and source inspection. No authenticated API calls with separate test accounts were performed; no story content was read; no migration was applied; no production data or permissions changed. PR #60 remains a draft and unmerged.
