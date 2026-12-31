# NEXORA owner command endpoint — development only

The Edge Function source `supabase/functions/nexora-owner-command/index.ts` adds an authenticated, read-only command endpoint for the owner.

## Supported areas
- Aqdili: reads the owner-only Aqdili cards.
- Delivery: reads delivery order summaries.
- Stores: reads merchant/store summaries.
- Jobs: reads job listing summaries.

## Security
- Requires a valid Supabase JWT and resolves the user with `auth.getUser()`.
- Calls the existing `nexora_is_delivery_owner()` permission function; it does not trust a role supplied by the browser.
- Uses the caller's anon-key client and JWT, so existing RLS policies remain in force.
- Uses fixed table names and fixed field allowlists. User text cannot select a table, column, SQL statement, or RPC.
- Read-only SELECT operations only; no inserts, updates, deletes, storage writes, or service-role key.
- Excludes customer names, phone numbers, addresses, private messages, and payment references.
- Existing order records are explicitly labelled as potentially synthetic/test data.

## Current status
- Source and static security-contract tests are in the isolated `ai-lab/owner-tools-v0` branch.
- The function has **not** been deployed.
- It is not yet wired to the owner UI.
- The test workflow validates static contracts, not authenticated end-to-end execution.
- Do not merge or deploy until the source is reviewed and the owner tests it with their authenticated account.
