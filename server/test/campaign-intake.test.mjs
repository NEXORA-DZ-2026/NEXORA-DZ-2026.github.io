import test from "node:test";
import assert from "node:assert/strict";
import {
  CAMPAIGN_SUPPORTED_PLATFORMS,
  createCampaignRequest,
  validateCampaignApproval,
  validateCampaignDestination,
} from "../core/campaign-intake.mjs";

const validInput = (overrides = {}) => ({
  requesterId: "customer-01",
  destinationUrl: "https://www.instagram.com/example.creator/",
  platforms: ["instagram", "facebook", "youtube"],
  objective: "profile_visits",
  durationDays: 7,
  budgetMinorUnits: 250000,
  currency: "DZD",
  rightsConfirmed: true,
  ...overrides,
});

test("classifies common social profile destinations and generic websites", () => {
  assert.equal(validateCampaignDestination("https://youtu.be/abc123").detectedPlatform, "youtube");
  assert.equal(validateCampaignDestination("https://www.tiktok.com/@creator").detectedPlatform, "tiktok");
  assert.equal(validateCampaignDestination("https://example.com/landing").destinationType, "website_or_landing_page");
});

test("rejects insecure, credential-bearing, local and private-network URLs", () => {
  for (const url of [
    "http://example.com", "javascript:alert(1)", "https://user:pass@example.com",
    "https://localhost/admin", "https://service.local/path", "https://127.0.0.1/",
    "https://10.1.2.3/", "https://192.168.1.10/", "https://[::1]/",
  ]) assert.throws(() => validateCampaignDestination(url));
});

test("creates a customer campaign request with zero launch and spend authorization", () => {
  const request = createCampaignRequest(validInput());
  assert.equal(request.destination.detectedPlatform, "instagram");
  assert.deepEqual(request.platforms, ["instagram", "facebook", "youtube"]);
  assert.equal(request.status, "awaiting_customer_approval");
  assert.equal(request.spendAuthorized, false);
  assert.equal(request.launchAuthorized, false);
  assert.equal(request.approval.budgetApproved, false);
  assert.equal(request.estimate, null);
});

test("requires destination rights, selected detected platform, and valid campaign controls", () => {
  assert.throws(() => createCampaignRequest(validInput({ rightsConfirmed: false })), /destination_rights_confirmation_required/);
  assert.throws(() => createCampaignRequest(validInput({ platforms: ["facebook"] })), /destination_platform_not_selected/);
  assert.throws(() => createCampaignRequest(validInput({ platforms: ["instagram", "instagram"] })), /duplicate_campaign_platform/);
  assert.throws(() => createCampaignRequest(validInput({ platforms: ["instagram", "unlisted"] })), /unsupported_campaign_platform/);
  assert.throws(() => createCampaignRequest(validInput({ objective: "fake_followers" })), /unsupported_campaign_objective/);
  assert.throws(() => createCampaignRequest(validInput({ durationDays: 2 })), /invalid_campaign_duration/);
  assert.throws(() => createCampaignRequest(validInput({ budgetMinorUnits: -1 })), /invalid_campaign_budget/);
  assert.throws(() => createCampaignRequest(validInput({ currency: "XYZ" })), /unsupported_campaign_currency/);
  assert.throws(() => createCampaignRequest(validInput({ currency: "CAD" })), /unsupported_campaign_currency/);
});

test("approval requires every customer decision and still cannot authorize spending or launch", () => {
  const request = createCampaignRequest(validInput());
  assert.throws(() => validateCampaignApproval(request, { creativesApproved: true }), /campaign_platformsAndAudienceApproved_required/);
  const approved = validateCampaignApproval(request, {
    creativesApproved: true,
    platformsAndAudienceApproved: true,
    scheduleApproved: true,
    budgetApproved: true,
    approvedAt: "2027-01-01T12:00:00.000Z",
  });
  assert.equal(approved.status, "approved_for_platform_eligibility_review");
  assert.equal(approved.spendAuthorized, false);
  assert.equal(approved.launchAuthorized, false);
});

test("platform list is explicit and stable", () => {
  assert.ok(CAMPAIGN_SUPPORTED_PLATFORMS.includes("tiktok"));
  assert.ok(CAMPAIGN_SUPPORTED_PLATFORMS.includes("youtube"));
  assert.ok(CAMPAIGN_SUPPORTED_PLATFORMS.includes("website"));
});
