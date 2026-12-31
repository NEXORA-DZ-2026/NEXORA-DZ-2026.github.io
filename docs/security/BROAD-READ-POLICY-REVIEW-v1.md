# NEXORA — Broad public read policy review v1

**Date:** 2026-12-31  
**Status:** Read-only catalog review plus rollback-only policy test.

## Policies with unconditional SELECT

Three public tables had a permissive SELECT policy with `USING (true)`:

1. `nexora_ad_pricing` — fields are campaign type, public price per day, enabled flag, update timestamp. This is public campaign pricing; unconditional authenticated read is intentional.
2. `nexora_ad_settings` — fields are advertising display/config flags and AdSense client/slot identifiers. These are public-facing integration configuration identifiers, not secret keys; unconditional authenticated read is intentional.
3. `nexora_marketplace_product_reactions` — fields include product ID, user ID, emoji and timestamp. Unconditional read exposed all reaction rows to every authenticated user, including reactions for unavailable products or inactive merchants. This is broader than the marketplace comment policy and not needed for the expected active-product experience.

## Prepared remediation

A development-branch migration replaces only the marketplace reaction SELECT policy with a rule requiring:
- the product's merchant to be active; and
- the product to be available, or the caller to own the merchant store, or the caller to be the NEXORA delivery owner.

The existing insert, update, and delete policies remain unchanged. Insert remains bound to the caller's own user ID and an available product at an active merchant; delete remains bound to the caller's own user ID.

## Test evidence

The migration and structural test were applied inside a single SQL transaction against the current project, then rolled back. The structural assertions passed. A subsequent catalog read confirmed the original production policy `Marketplace reactions visible USING (true)` remained unchanged, proving the test did not leave a production schema modification behind.

The live reaction table contained zero rows at the time of review. The policy is still an overbroad future-access rule until the migration is approved and applied.

## Remaining verification

The test verifies policy shape, not full runtime behavior. Before production rollout, test with two synthetic authenticated accounts:
- active product reactions are visible to ordinary users;
- unavailable product reactions are hidden from unrelated users;
- the merchant owner can read reactions for their own active store;
- unrelated merchants cannot read one another's unavailable product reactions;
- one user cannot update or delete another user's reaction.
