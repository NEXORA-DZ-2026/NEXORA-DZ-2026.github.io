import test from "node:test";
import assert from "node:assert/strict";
import { createCampaignQuote } from "../core/campaign-pricing.mjs";
import { createPromotionBrandingSpec, verifyPromotionBranding } from "../core/promotion-branding.mjs";

const rateCard = {
  version: "owner-rate-card-v1",
  currency: "DZD",
  dailyServiceFeeMinorUnits: { normal_post: 20000, video: 30000, full_page: 50000 },
  platformDailyFeeMinorUnits: { tiktok: 0, facebook: 0, instagram: 0, youtube: 0 },
  creativeProductionFeeMinorUnits: { normal_post: 0, video: 0, full_page: 0 },
};

test("quotes owner service revenue separately from platform ad spend", () => {
  const quote = createCampaignQuote({
    campaignType: "video", durationDays: 3, platforms: ["tiktok", "instagram"],
    currency: "DZD", adSpendMinorUnits: 100000, rateCard,
  });
  assert.equal(quote.breakdown.nexoraDailyServiceFee, 90000);
  assert.equal(quote.breakdown.platformServiceFees, 0);
  assert.equal(quote.breakdown.nexoraServiceRevenue, 90000);
  assert.equal(quote.breakdown.platformAdSpend, 100000);
  assert.equal(quote.breakdown.customerTotal, 190000);
  assert.equal(quote.paymentAuthorized, false);
  assert.equal(quote.campaignLaunchAuthorized, false);
  assert.equal(quote.status, "awaiting_customer_acceptance");
});

test("fails closed when the owner has not configured a platform fee", () => {
  assert.throws(() => createCampaignQuote({
    campaignType: "normal_post", durationDays: 3, platforms: ["unknown_platform"],
    currency: "DZD", adSpendMinorUnits: 0, rateCard,
  }), /platform_service_rate_missing/);
});

test("enforces the three-day minimum and rejects malformed values", () => {
  assert.throws(() => createCampaignQuote({
    campaignType: "normal_post", durationDays: 2, platforms: ["facebook"],
    currency: "DZD", adSpendMinorUnits: 0, rateCard,
  }), /invalid_campaign_duration/);
  assert.throws(() => createCampaignQuote({
    campaignType: "normal_post", durationDays: 3, platforms: ["facebook"],
    currency: "EUR", adSpendMinorUnits: 0, rateCard,
  }), /rate_card_currency_mismatch/);
});

test("every promotion gets a small safe-area NEXORA logo requirement", () => {
  const spec = createPromotionBrandingSpec();
  assert.equal(spec.required, true);
  assert.equal(spec.brand, "NEXORA");
  assert.equal(spec.maxWidthRatio, 0.08);
  assert.equal(spec.mustBeEmbeddedInExport, true);
  assert.equal(spec.respectPlatformSafeAreas, true);
});

test("branding gate refuses unbranded or unverified exports", () => {
  assert.throws(() => verifyPromotionBranding({ brandingApplied: false }), /nexora_branding_missing/);
  assert.throws(() => verifyPromotionBranding({
    brandingApplied: true, brandingEmbedded: true, logoAssetId: "nexora-primary-mark",
    safeAreaChecked: false,
  }), /promotion_branding_safe_area_not_checked/);
  assert.deepEqual(verifyPromotionBranding({
    brandingApplied: true, brandingEmbedded: true, logoAssetId: "nexora-primary-mark",
    safeAreaChecked: true,
  }), { verified: true, brand: "NEXORA", logoAssetId: "nexora-primary-mark" });
});
