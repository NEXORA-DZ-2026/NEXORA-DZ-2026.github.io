import test from "node:test";
import assert from "node:assert/strict";
import { createPromotionLifecycle, getPromotionLifecycleState } from "../core/promotion-lifecycle.mjs";

const lifecycle = () => createPromotionLifecycle({
  startsAt: "2027-01-02T10:00:00.000Z",
  endsAt: "2027-01-05T10:00:00.000Z",
});

test("keeps NEXORA branding required throughout the campaign window", () => {
  const campaign = lifecycle();
  assert.equal(campaign.brandingRequired, true);
  assert.equal(campaign.keepBrandingUntilEnd, true);
  assert.equal(campaign.originalCreativeMustRemainUnmodified, true);
  assert.deepEqual(getPromotionLifecycleState(campaign, "2027-01-03T10:00:00.000Z"), {
    status: "active", brandingRequired: true, distributionAllowed: true, stopDistribution: false,
  });
});

test("does not distribute before start and stops automatically at the exact end", () => {
  const campaign = lifecycle();
  assert.equal(getPromotionLifecycleState(campaign, "2027-01-01T23:59:59.999Z").distributionAllowed, false);
  assert.equal(getPromotionLifecycleState(campaign, "2027-01-05T10:00:00.000Z").status, "expired");
  assert.equal(getPromotionLifecycleState(campaign, "2027-01-05T10:00:00.000Z").stopDistribution, true);
  assert.equal(getPromotionLifecycleState(campaign, "2027-01-05T10:00:00.000Z").brandingRequired, true);
});

test("rejects invalid or reversed campaign windows", () => {
  assert.throws(() => createPromotionLifecycle({ startsAt: "not-a-date", endsAt: "2027-01-05T10:00:00Z" }), /invalid_promotion_start/);
  assert.throws(() => createPromotionLifecycle({ startsAt: "2027-01-05T10:00:00Z", endsAt: "2027-01-05T10:00:00Z" }), /promotion_end_must_follow_start/);
});
