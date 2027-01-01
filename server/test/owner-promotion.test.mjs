import test from "node:test";
import assert from "node:assert/strict";
import {
  createOwnerPromotionCampaign,
  OWNER_PROMOTION_CONTENT_TYPES,
  OWNER_PROMOTION_PLATFORMS,
} from "../core/owner-promotion.mjs";

const owner = { subject: "owner-001", roles: ["owner"] };
const base = (overrides = {}) => ({
  campaignId: "campaign-001", kind: "nexora_brand",
  creativeAssetId: "nexora-launch-video",
  platforms: ["tiktok", "instagram", "facebook", "youtube", "website"],
  objective: "reach", durationDays: 7,
  startsAt: "2027-01-03T00:00:00.000Z", endsAt: "2027-01-10T00:00:00.000Z",
  currency: "DZD", externalAdSpendMinorUnits: 250000,
  websiteDestination: "https://nexora-dz-2026.github.io/",
  ...overrides,
});

test("owner can prepare a NEXORA brand campaign across external platforms", async () => {
  const c = await createOwnerPromotionCampaign({ principal: owner, input: base() });
  assert.equal(c.kind, "nexora_brand");
  assert.equal(c.ownerId, owner.subject);
  assert.deepEqual(c.platforms, ["tiktok", "instagram", "facebook", "youtube", "website"]);
  assert.equal(c.externalAdSpendMinorUnits, 250000);
  assert.equal(c.nexoraInternalMediaSpendMinorUnits, 0);
  assert.equal(c.accountConnectionRequired, true);
  assert.equal(c.spendAuthorized, false);
  assert.equal(c.launchAuthorized, false);
});

test("owner can select a NEXORA video, page, post or account using trusted resolver", async () => {
  for (const type of OWNER_PROMOTION_CONTENT_TYPES) {
    const c = await createOwnerPromotionCampaign({
      principal: owner,
      input: base({ kind: "internal_content", creativeAssetId: undefined, target: { type, id: "content-123" }, platforms: ["tiktok", "youtube"], internalPlacements: ["feed", "video_feed"] }),
      targetResolver: async ({ type: t, id }) => ({ exists: true, promotable: true, type: t, id }),
    });
    assert.deepEqual(c.target, { type, id: "content-123" });
    assert.equal(c.creativeAssetId, null);
    assert.equal(c.launchAuthorized, false);
  }
});

test("non-owner and unverified internal targets are rejected", async () => {
  await assert.rejects(() => createOwnerPromotionCampaign({ principal: { subject: "u", roles: ["member"] }, input: base() }), /owner_role_required/);
  await assert.rejects(() => createOwnerPromotionCampaign({
    principal: owner, input: base({ kind: "internal_content", target: { type: "post", id: "post-1" } }),
    targetResolver: async () => ({ exists: true, promotable: false }),
  }), /internal_content_not_promotable/);
});

test("owner campaign rejects duplicate platforms, invalid duration and unsupported content", async () => {
  await assert.rejects(() => createOwnerPromotionCampaign({ principal: owner, input: base({ platforms: ["tiktok", "tiktok"] }) }), /duplicate_owner_campaign_platform/);
  await assert.rejects(() => createOwnerPromotionCampaign({ principal: owner, input: base({ durationDays: 2 }) }), /invalid_owner_campaign_duration/);
  await assert.rejects(() => createOwnerPromotionCampaign({
    principal: owner, input: base({ kind: "internal_content", target: { type: "comment", id: "c1" } }),
    targetResolver: async () => ({ exists: true, promotable: true }),
  }), /unsupported_internal_content_type/);
  assert.ok(OWNER_PROMOTION_PLATFORMS.includes("tiktok"));
  assert.ok(OWNER_PROMOTION_PLATFORMS.includes("youtube"));
});

test("internal-only campaign has zero external platform media spend", async () => {
  const c = await createOwnerPromotionCampaign({
    principal: owner,
    input: base({ platforms: ["website"], externalAdSpendMinorUnits: 0, kind: "internal_content", target: { type: "page", id: "page-01" } }),
    targetResolver: async () => ({ exists: true, promotable: true }),
  });
  assert.equal(c.externalAdSpendMinorUnits, 0);
  assert.equal(c.externalPlatformAuthorizationRequired, false);
});
