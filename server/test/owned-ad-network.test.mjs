import test from "node:test";
import assert from "node:assert/strict";
import {
  createOwnedNetworkCampaign, selectOwnedNetworkAds,
  validateOwnedNetworkImpression, summarizeOwnedNetworkRevenue,
} from "../core/owned-ad-network.mjs";

const now = "2027-01-01T12:00:00.000Z";
const campaign = (overrides = {}) => createOwnedNetworkCampaign({
  id: "camp-1", ownerId: "owner-1", paymentStatus: "paid",
  paymentVerifiedAt: "2027-01-01T10:00:00.000Z",
  creative: { approved: true, brandingApplied: true, brandingEmbedded: true, sha256: "a".repeat(64) },
  placements: ["feed", "stories"], startsAt: "2027-01-01T11:00:00.000Z",
  endsAt: "2027-01-04T11:00:00.000Z", dailyFrequencyCap: 2,
  dailyImpressionTarget: 1000, targeting: { countries: ["DZ"], languages: ["ar"] },
  ...overrides,
});

test("internal campaigns require verified payment, approved branded creative and owned placements", () => {
  assert.throws(() => campaign({ paymentStatus: "pending" }), /owned_campaign_payment_not_verified/);
  assert.throws(() => campaign({ creative: { approved: true, brandingApplied: false, brandingEmbedded: false, sha256: "a".repeat(64) } }), /owned_campaign_nexora_branding_required/);
  assert.equal(campaign().distributionChannel, "nexora_owned_inventory");
  assert.equal(campaign().externalPlatformSpendMinorUnits, 0);
});

test("delivery selects only active paid campaigns matching placement and audience", () => {
  const dz = campaign();
  const fr = campaign({ id: "camp-2", targeting: { countries: ["FR"], languages: ["fr"] } });
  const selected = selectOwnedNetworkAds({ campaigns: [fr, dz], placement: "feed", viewer: { id: "viewer-1", country: "DZ", language: "ar" }, now, maxAds: 2 });
  assert.deepEqual(selected.map((x) => x.id), ["camp-1"]);
  assert.equal(selectOwnedNetworkAds({ campaigns: [dz], placement: "stores", viewer: { id: "viewer-1", country: "DZ", language: "ar" }, now }).length, 0);
});

test("least-delivered-first pacing and daily frequency caps are enforced", () => {
  const first = campaign();
  const second = campaign({ id: "camp-2", dailyImpressionTarget: 1000 });
  const selected = selectOwnedNetworkAds({ campaigns: [first, second], placement: "feed", viewer: { id: "viewer-1", country: "DZ", language: "ar" }, now, maxAds: 2, delivery: { "camp-1": { impressionsToday: 500, viewerImpressionsToday: 0 }, "camp-2": { impressionsToday: 100, viewerImpressionsToday: 0 } } });
  assert.deepEqual(selected.map((x) => x.id), ["camp-2", "camp-1"]);
  const capped = selectOwnedNetworkAds({ campaigns: [first], placement: "feed", viewer: { id: "viewer-1", country: "DZ", language: "ar" }, now, delivery: { "camp-1": { impressionsToday: 0, viewerImpressionsToday: 2 } } });
  assert.equal(capped.length, 0);
});

test("impression billing requires a genuinely viewable placement during paid window", () => {
  const c = campaign();
  assert.throws(() => validateOwnedNetworkImpression({ campaign: c, viewerId: "viewer-1", placement: "feed", visibleRatio: 0.2, visibleMs: 1500, now }), /impression_not_viewable/);
  assert.throws(() => validateOwnedNetworkImpression({ campaign: c, viewerId: "viewer-1", placement: "feed", visibleRatio: 0.8, visibleMs: 500, now }), /impression_view_duration_too_short/);
  const event = validateOwnedNetworkImpression({ campaign: c, viewerId: "viewer-1", placement: "feed", visibleRatio: 0.8, visibleMs: 1500, now });
  assert.equal(event.billable, true);
  assert.equal(event.externalPlatformSpendMinorUnits, 0);
  assert.throws(() => validateOwnedNetworkImpression({ campaign: c, viewerId: "viewer-1", placement: "feed", visibleRatio: 0.8, visibleMs: 1500, now: "2027-01-05T00:00:00.000Z" }), /owned_campaign_outside_paid_window/);
});

test("revenue separates creator payout from NEXORA net and external media spend", () => {
  assert.deepEqual(summarizeOwnedNetworkRevenue({ campaignFeeMinorUnits: 10000, creatorPayoutMinorUnits: 2500 }), {
    grossCampaignRevenueMinorUnits: 10000, creatorPayoutMinorUnits: 2500,
    nexoraNetRevenueMinorUnits: 7500, externalPlatformSpendMinorUnits: 0,
    revenueSource: "nexora_owned_inventory",
  });
  assert.throws(() => summarizeOwnedNetworkRevenue({ campaignFeeMinorUnits: 100, creatorPayoutMinorUnits: 101 }), /creator_payout_exceeds_campaign_fee/);
});
