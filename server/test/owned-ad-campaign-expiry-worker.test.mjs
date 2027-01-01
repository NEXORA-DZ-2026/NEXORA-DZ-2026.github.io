import test from "node:test";
import assert from "node:assert/strict";
import { runOwnedAdCampaignExpiryWorker } from "../core/owned-ad-campaign-expiry-worker.mjs";

test("runs one bounded expiry pass and reports ids without exposing payment data", async () => {
  let args;
  const result = await runOwnedAdCampaignExpiryWorker({
    ownedAdNetwork: { async expireCampaigns(value) { args = value; return [{ id: "campaign-a" }, { id: "campaign-b" }]; } },
    at: "2027-01-05T10:00:00.000Z",
    batchSize: 2,
  });
  assert.equal(args.limit, 2);
  assert.equal(args.at.toISOString(), "2027-01-05T10:00:00.000Z");
  assert.deepEqual(result, {
    processed: 2, campaignIds: ["campaign-a", "campaign-b"],
    cutoff: "2027-01-05T10:00:00.000Z", hasMore: true,
  });
});

test("fails closed when worker adapter or bounds are invalid", async () => {
  await assert.rejects(() => runOwnedAdCampaignExpiryWorker({}), /adapter_required/);
  await assert.rejects(() => runOwnedAdCampaignExpiryWorker({
    ownedAdNetwork: { async expireCampaigns() { return []; } }, batchSize: 0,
  }), /batch_size/);
  await assert.rejects(() => runOwnedAdCampaignExpiryWorker({
    ownedAdNetwork: { async expireCampaigns() { return {}; } },
  }), /worker_result/);
});
