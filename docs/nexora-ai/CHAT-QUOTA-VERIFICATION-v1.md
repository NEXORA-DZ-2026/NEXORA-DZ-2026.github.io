# NEXORA AI Chat Quota — Live Verification v1

**Date:** 2026-12-31  
**Environment:** Existing Supabase project `axobukkkzamsejlemzhn`  
**Branch:** `ai/nexora-ai-foundation`  
**Scope:** Read-only schema inspection plus a transaction-scoped integration test. No persistent usage rows were changed.

## Schema and migration inspection

Confirmed in the connected Supabase database:
- `public.nexora_ai_chat_usage` exists.
- `nexora_ai_usage_counter_guard_trigger` exists and is enabled.
- `nexora_reserve_ai_chat(uuid)` is SECURITY DEFINER.
- Anonymous users cannot SELECT the usage table.
- Authenticated users cannot UPDATE the usage table.
- No PUBLIC, anon, or authenticated EXECUTE grant exists for the quota RPC.
- The migrations ledger includes the server-only quota hardening migration.

## Executed integration test

A transaction-scoped SQL test used the configured NEXORA owner account as a valid auth.users fixture:
1. Removed that account's quota row inside the test transaction.
2. Set the request role claim to `authenticated` and confirmed the RPC raises insufficient_privilege.
3. Set the request role claim to `service_role`.
4. Called the quota RPC 11 times.
5. Asserted that minute/day counters increased exactly from 1 through 11.
6. Asserted requests 1–10 were allowed and request 11 was denied.
7. Rolled back the transaction.

**Observed result:** PASS. The SQL tool returned the explicit success result after the transaction rollback. No test usage row persisted.

## Test harness note

A separate attempt to simulate a minute rollover by directly updating the usage row was invalid: the database's BEFORE UPDATE counter trigger correctly treats that update as a usage event. The attempt failed its own expected-count assertion and was not used as evidence of an application defect. The committed reproducible test avoids this invalid manipulation.

## Remaining coverage

- The live test covered server-only RPC authorization and the per-minute 10-request boundary.
- A 100-per-day rollover boundary was not simulated in production because doing so safely requires a separate isolated database or a dedicated clock abstraction.
- This does not test the external model provider, browser UI, private inference runtime, or end-to-end chat response.
- No production function was changed, no secrets were read, and no deployment or merge occurred.
