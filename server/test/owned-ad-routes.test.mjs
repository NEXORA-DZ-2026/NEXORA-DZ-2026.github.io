import test from "node:test";
import assert from "node:assert/strict";
import { createNexoraServer } from "../core/server.mjs";

const userId = "123e4567-e89b-42d3-a456-426614174099";
const paymentReference = "payment-reference-123";
const creative = { approved: true, brandingApplied: true, brandingEmbedded: true, sha256: "a".repeat(64) };
const verifier = async (token) => {
  if (!["member-token", "owner-token"].includes(token)) throw new Error("bad token");
  return { sub: userId, tenant_id: "tenant-nexora", roles: token === "owner-token" ? ["owner"] : ["member"] };
};
async function withServer(options, run) {
  const server = createNexoraServer({ verifyAccessToken: verifier, ...options });
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  try { await run("http://127.0.0.1:" + server.address().port); }
  finally { await new Promise((resolve, reject) => server.close((e) => e ? reject(e) : resolve())); }
}
const body = () => ({
  paymentReference, creativeAssetId: "asset-001", placements: ["feed"],
  startsAt: "2027-01-02T00:00:00.000Z", endsAt: "2027-01-05T00:00:00.000Z",
  dailyFrequencyCap: 2, dailyImpressionTarget: 100, targeting: { countries: ["DZ"] },
});
function auth(token="member-token") { return { authorization: "Bearer " + token, "content-type": "application/json" }; }

test("campaign creation requires authentication and trusted payment plus branded creative", async () => {
  const calls = [];
  const network = { async createCampaign(args) { calls.push(args); return { id: args.campaign.id, owner_id: args.campaign.ownerId }; } };
  await withServer({
    ownedAdNetwork: network,
    verifyOwnedAdPayment: async ({ paymentReference: ref, userId: uid }) => ({ verified: true, status: "paid", userId: uid, paymentReference: ref, verifiedAt: "2027-01-01T12:00:00.000Z", amountMinorUnits: 5000, currency: "DZD" }),
    verifyOwnedAdCreative: async () => creative,
  }, async (base) => {
    const denied = await fetch(base + "/v1/owned-ads/campaigns", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body()) });
    assert.equal(denied.status, 401);
    const accepted = await fetch(base + "/v1/owned-ads/campaigns", { method: "POST", headers: auth(), body: JSON.stringify(body()) });
    assert.equal(accepted.status, 201);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].campaign.ownerId, userId);
    assert.equal(calls[0].campaign.paymentStatus, "paid");
    assert.equal(calls[0].campaignFeeMinorUnits, 5000);
    assert.equal(calls[0].paymentReference, paymentReference);
    assert.equal(calls[0].campaign.creative.brandingEmbedded, true);
  });
});

test("client cannot self-assert payment or creative approval", async () => {
  const network = { async createCampaign() { assert.fail("must not create"); } };
  await withServer({
    ownedAdNetwork: network,
    verifyOwnedAdPayment: async ({ userId }) => ({ verified: false, status: "pending", userId }),
    verifyOwnedAdCreative: async () => creative,
  }, async (base) => {
    const response = await fetch(base + "/v1/owned-ads/campaigns", { method: "POST", headers: auth(), body: JSON.stringify({ ...body(), paymentStatus: "paid", creative }) });
    assert.equal(response.status, 402);
    assert.equal((await response.json()).error, "verified_payment_required");
  });
});

test("revenue endpoint is owner-only and unavailable fails closed", async () => {
  await withServer({ ownedAdNetwork: { async getRevenueSummary({ ownerId }) { return { ownerId, net: 1234 }; } } }, async (base) => {
    const member = await fetch(base + "/v1/owned-ads/revenue", { headers: auth() });
    assert.equal(member.status, 403);
    const owner = await fetch(base + "/v1/owned-ads/revenue", { headers: auth("owner-token") });
    assert.equal(owner.status, 200);
    assert.equal((await owner.json()).revenue.net, 1234);
  });
  await withServer({}, async (base) => {
    const response = await fetch(base + "/v1/owned-ads/campaigns", { method: "POST", headers: auth(), body: JSON.stringify(body()) });
    assert.equal(response.status, 503);
  });
});

test("campaign list, status transitions and analytics are scoped to authenticated owner", async () => {
  const calls = [];
  const network = {
    async listCampaigns({ ownerId }) { calls.push(["list", ownerId]); return [{ id: "campaign-01", status: "paused" }]; },
    async updateCampaignStatus(args) { calls.push(["update", args]); return args.ownerId === userId ? { id: args.campaignId, status: args.status } : null; },
    async getCampaignAnalytics(args) { calls.push(["analytics", args]); return args.ownerId === userId ? { recorded_impressions: 12 } : null; },
  };
  await withServer({ ownedAdNetwork: network }, async (base) => {
    const listed = await fetch(base + "/v1/owned-ads/campaigns", { headers: auth() });
    assert.equal(listed.status, 200);
    assert.equal((await listed.json()).campaigns[0].id, "campaign-01");
    const paused = await fetch(base + "/v1/owned-ads/campaigns/123e4567-e89b-42d3-a456-426614174099/status", {
      method: "PATCH", headers: auth(), body: JSON.stringify({ status: "paused" }),
    });
    assert.equal(paused.status, 200);
    const invalid = await fetch(base + "/v1/owned-ads/campaigns/123e4567-e89b-42d3-a456-426614174099/status", {
      method: "PATCH", headers: auth(), body: JSON.stringify({ status: "running" }),
    });
    assert.equal(invalid.status, 400);
    const stats = await fetch(base + "/v1/owned-ads/campaigns/123e4567-e89b-42d3-a456-426614174099/analytics", { headers: auth() });
    assert.equal(stats.status, 200);
    assert.equal((await stats.json()).analytics.recorded_impressions, 12);
    assert.equal(calls.length, 3);
  });
});

test("campaign management refuses cross-owner access and invalid transitions", async () => {
  const network = {
    async listCampaigns() { return []; },
    async updateCampaignStatus() { return null; },
    async getCampaignAnalytics() { return null; },
  };
  await withServer({ ownedAdNetwork: network }, async (base) => {
    const response = await fetch(base + "/v1/owned-ads/campaigns/123e4567-e89b-42d3-a456-426614174000/status", {
      method: "PATCH", headers: auth(), body: JSON.stringify({ status: "cancelled" }),
    });
    assert.equal(response.status, 404);
    const analytics = await fetch(base + "/v1/owned-ads/campaigns/123e4567-e89b-42d3-a456-426614174000/analytics", { headers: auth() });
    assert.equal(analytics.status, 404);
  });
});
