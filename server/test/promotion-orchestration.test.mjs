import test from "node:test";
import assert from "node:assert/strict";
import {
  createPromotionOrder, acceptPromotionQuote, attachPromotionalCreative,
  approvePromotionalCreative, schedulePromotion, getPromotionOrderRuntimeState,
} from "../core/promotion-orchestration.mjs";

const rateCard = {
  version: "owner-rate-card-test-v1",
  currency: "DZD",
  dailyServiceFeeMinorUnits: { normal_post: 20000, video: 30000, full_page: 50000 },
  platformDailyFeeMinorUnits: { instagram: 0, facebook: 0 },
  creativeProductionFeeMinorUnits: { normal_post: 0, video: 0, full_page: 0 },
};
const initial = () => createPromotionOrder({
  requesterId: "customer-01",
  destinationUrl: "https://www.instagram.com/example.creator/",
  platforms: ["instagram", "facebook"],
  objective: "profile_visits",
  durationDays: 3,
  budgetMinorUnits: 100000,
  currency: "DZD",
  rightsConfirmed: true,
  campaignType: "video",
  rateCard,
});
const accepted = () => acceptPromotionQuote(initial(), {
  accepted: true, acceptedAt: "2027-01-01T10:00:00.000Z",
  approval: {
    creativesApproved: true, platformsAndAudienceApproved: true,
    scheduleApproved: true, budgetApproved: true,
    approvedAt: "2027-01-01T10:00:00.000Z",
  },
});
const branded = () => attachPromotionalCreative(accepted(), {
  brandingApplied: true, brandingEmbedded: true, logoAssetId: "nexora-icon-192",
  safeAreaChecked: true, creatorReviewRequired: true,
  outputSha256: "a".repeat(64), outputBytes: 1000,
});

test("order remains blocked until customer accepts quote and approvals", () => {
  const order = initial();
  assert.equal(order.status, "awaiting_customer_acceptance");
  assert.equal(order.spendAuthorized, false);
  assert.equal(order.launchAuthorized, false);
  assert.throws(() => acceptPromotionQuote(order, { accepted: false }), /customer_quote_acceptance_required/);
});

test("requires branded creative and creator review before payment/platform handoff", () => {
  assert.equal(branded().status, "awaiting_creator_review");
  assert.throws(() => attachPromotionalCreative(accepted(), {
    brandingApplied: false, brandingEmbedded: false, logoAssetId: "nexora-icon-192",
    safeAreaChecked: false, creatorReviewRequired: true, outputSha256: "b".repeat(64),
  }), /nexora_branding_missing/);
  assert.equal(approvePromotionalCreative(branded(), { approved: true, approvedAt: "2027-01-01T11:00:00.000Z" }).status,
    "awaiting_payment_and_platform_authorization");
});

test("scheduling requires verified payment and authorization for every selected platform", () => {
  const ready = approvePromotionalCreative(branded(), { approved: true, approvedAt: "2027-01-01T11:00:00.000Z" });
  const base = {
    paymentVerifiedAt: "2027-01-01T12:00:00.000Z", paymentReference: "PAY-12345",
    authorizedPlatforms: ["instagram", "facebook"],
    startsAt: "2027-01-02T10:00:00.000Z", endsAt: "2027-01-05T10:00:00.000Z",
  };
  assert.throws(() => schedulePromotion(ready, { ...base, paymentVerifiedAt: null }), /payment_verification_required/);
  assert.throws(() => schedulePromotion(ready, { ...base, authorizedPlatforms: ["instagram"] }), /all_campaign_platforms_must_be_authorized/);
  const scheduled = schedulePromotion(ready, base);
  assert.equal(scheduled.status, "scheduled");
  assert.equal(scheduled.spendAuthorized, false);
  assert.equal(scheduled.launchAuthorized, false);
  assert.equal(getPromotionOrderRuntimeState(scheduled, "2027-01-03T10:00:00.000Z").status, "active");
  const expired = getPromotionOrderRuntimeState(scheduled, "2027-01-05T10:00:00.000Z");
  assert.equal(expired.status, "expired");
  assert.equal(expired.brandingRequired, true);
  assert.equal(expired.stopDistribution, true);
  assert.equal(expired.launchAuthorized, false);
});

test("rejects campaigns whose scheduled duration is shorter than the paid duration", () => {
  const ready = approvePromotionalCreative(branded(), { approved: true, approvedAt: "2027-01-01T11:00:00.000Z" });
  assert.throws(() => schedulePromotion(ready, {
    paymentVerifiedAt: "2027-01-01T12:00:00.000Z", paymentReference: "PAY-12345",
    authorizedPlatforms: ["instagram", "facebook"],
    startsAt: "2027-01-02T10:00:00.000Z", endsAt: "2027-01-04T10:00:00.000Z",
  }), /promotion_window_shorter_than_purchased_duration/);
});
