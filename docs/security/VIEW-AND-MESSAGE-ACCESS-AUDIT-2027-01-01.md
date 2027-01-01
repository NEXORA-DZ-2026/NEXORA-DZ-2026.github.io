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
