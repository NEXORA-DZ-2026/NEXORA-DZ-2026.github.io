# Marketplace reaction visibility hardening

**Date:** 2026-12-31  
**Target:** NEXORA Supabase public schema  
**Status:** Migration and structural test committed to development branch; not applied to production.

## Finding

The live policy `Marketplace reactions visible` on `public.nexora_marketplace_product_reactions` used `USING (true)` for every authenticated user. This exposes reaction rows (including user IDs and emoji values) across all products, including products that are unavailable or whose merchant is inactive.

The table currently contains zero reaction rows, so no existing reaction records were exposed in the current snapshot. The policy remains an overbroad future-access rule.

## Prepared change

Migration `20261231180000_scope_marketplace_reaction_reads.sql` replaces the broad SELECT policy with a product-scoped rule:
- all authenticated users can read reactions only when the product is available and its merchant is active;
- the merchant owner can also read reactions on their own products while the merchant is active;
- the NEXORA delivery owner retains access;
- insert, update, and delete policies remain unchanged, including own-user checks.

## Verification

`supabase/tests/nexora_marketplace_reaction_policy_verification.sql` asserts the read policy is product-scoped and that insert/delete policies remain owner-scoped.

The test is a catalog-structure check, not a two-account API authorization test. Before production rollout, apply to an isolated clone and test:
1. Account A reads reactions for an active available product.
2. Account B cannot read reactions for an unavailable product owned by A.
3. A merchant can read reactions on their own active store's products.
4. An unrelated merchant cannot read another merchant's unavailable product reactions.
5. A non-owner cannot update or delete another user's reaction.

No production policy or reaction data was changed.


## Rollback-only test result

The proposed DROP/CREATE policy sequence was executed inside a transaction against the live database, followed by the structural assertions, and then rolled back. The assertions passed. A follow-up catalog query confirmed the original `Marketplace reactions visible USING (true)` policy remained in production. This validates the SQL shape without changing production state; it does not replace two-account API tests.
