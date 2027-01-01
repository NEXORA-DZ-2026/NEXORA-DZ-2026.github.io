import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresOwnedAdNetwork } from "../core/postgres-owned-ad-network.mjs";

const id = "123e4567-e89b-42d3-a456-426614174000";
const viewer = "123e4567-e89b-42d3-a456-426614174001";

function fakePool() {
  const calls = [];
  return {
    calls,
    async connect() {
      return {
        async query(sql, values) {
          calls.push({ sql, values });
          if (["BEGIN", "COMMIT", "ROLLBACK"].includes(sql)) return { rows: [] };
          if (sql.includes("INSERT INTO nexora_core.owned_ad_campaigns")) {
            return { rows: [{ id, status: "approved_for_internal_distribution" }] };
          }
          if (sql.includes("FOR UPDATE")) {
            return { rows: [{
              id, placements: ["feed"], starts_at: new Date("2027-01-01"),
              ends_at: new Date("2027-01-05"), daily_frequency_cap: 2,
              daily_impression_target: 10, status: "approved_for_internal_distribution",
              payment_status: "paid",
            }] };
          }
          if (sql.includes("SELECT count(*)")) return { rows: [{ total: 1, viewer_total: 0 }] };
          if (sql.includes("INSERT INTO nexora_core.owned_ad_impressions")) {
            return { rows: [{ id: 1, campaign_id: id }] };
          }
          return { rows: [] };
        },
        release() {},
      };
    },
    async query() { return { rows: [] }; },
  };
}

const campaign = () => ({
  id, ownerId: id, paymentStatus: "paid", paymentVerifiedAt: "2027-01-01T00:00:00Z",
  creative: { approved: true, brandingApplied: true, brandingEmbedded: true, sha256: "a".repeat(64) },
  placements: ["feed"], startsAt: "2027-01-01T00:00:00Z", endsAt: "2027-01-04T00:00:00Z",
  dailyFrequencyCap: 2, dailyImpressionTarget: 10,
});

test("stores campaign and revenue ledger atomically", async () => {
  const p = fakePool();
  const network = createPostgresOwnedAdNetwork(p);
  const result = await network.createCampaign({
    campaign: campaign(), paymentReference: "payment-test-0001", campaignFeeMinorUnits: 10000, creatorPayoutMinorUnits: 2500,
  });
  assert.equal(result.id, id);
  assert.ok(p.calls.some((call) => call.sql.includes("owned_ad_revenue_ledger")));
  assert.ok(p.calls.some((call) => call.sql === "BEGIN"));
});

test("records viewable impressions under row lock with database deduplication", async () => {
  const p = fakePool();
  const network = createPostgresOwnedAdNetwork(p, { now: () => new Date("2027-01-02T12:00:00Z") });
  const result = await network.recordImpression({
    campaignId: id, viewerId: viewer, placement: "feed", visibleRatio: 0.8, visibleMs: 1500,
  });
  assert.equal(result.recorded, true);
  assert.ok(p.calls.some((call) => call.sql.includes("FOR UPDATE")));
  assert.ok(p.calls.some((call) => call.sql.includes("ON CONFLICT")));
});

test("rejects non-viewable impressions and excess payouts before SQL", async () => {
  const p = fakePool();
  const network = createPostgresOwnedAdNetwork(p);
  await assert.rejects(() => network.recordImpression({
    campaignId: id, viewerId: viewer, placement: "feed", visibleRatio: 0.2, visibleMs: 1500,
  }), /not viewable/);
  await assert.rejects(() => network.createCampaign({
    campaign: campaign(), paymentReference: "payment-test-0002", campaignFeeMinorUnits: 10, creatorPayoutMinorUnits: 11,
  }), /exceeds/);
  assert.equal(p.calls.length, 0);
});

test("expires only due campaigns in a bounded, skip-locked transaction", async () => {
  const p = fakePool();
  const network = createPostgresOwnedAdNetwork(p);
  await network.expireCampaigns({ limit: 25, at: new Date("2027-01-05T10:00:00Z") });
  const expiry = p.calls.find((call) => call.sql.includes("WITH due AS"));
  assert.ok(expiry);
  assert.equal(expiry.values[1], 25);
  assert.equal(expiry.values[0].toISOString(), "2027-01-05T10:00:00.000Z");
  assert.match(expiry.sql, /FOR UPDATE SKIP LOCKED/);
  assert.match(expiry.sql, /ends_at <= \$1/);
  assert.ok(p.calls.some((call) => call.sql === "BEGIN"));
  assert.ok(p.calls.some((call) => call.sql === "COMMIT"));
});

test("rejects invalid expiry bounds before opening a transaction", async () => {
  const p = fakePool();
  const network = createPostgresOwnedAdNetwork(p);
  await assert.rejects(() => network.expireCampaigns({ limit: 1001 }), /batch limit/);
  await assert.rejects(() => network.expireCampaigns({ at: "invalid" }), /timestamp/);
  assert.equal(p.calls.length, 0);
});
