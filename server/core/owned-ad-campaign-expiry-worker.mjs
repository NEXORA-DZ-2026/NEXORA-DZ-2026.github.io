/**
 * One bounded expiry pass. A platform scheduler must invoke this repeatedly;
 * this module does not create timers or claim that a cron job is deployed.
 */
export async function runOwnedAdCampaignExpiryWorker({
  ownedAdNetwork,
  at = new Date(),
  batchSize = 100,
} = {}) {
  if (!ownedAdNetwork || typeof ownedAdNetwork.expireCampaigns !== "function") {
    throw new TypeError("owned_ad_campaign_expiry_adapter_required");
  }
  if (!Number.isSafeInteger(batchSize) || batchSize < 1 || batchSize > 1000) {
    throw new TypeError("invalid_expiry_batch_size");
  }
  const cutoff = at instanceof Date ? at : new Date(at);
  if (!Number.isFinite(cutoff.getTime())) throw new TypeError("invalid_expiry_timestamp");
  const campaigns = await ownedAdNetwork.expireCampaigns({ limit: batchSize, at: cutoff });
  if (!Array.isArray(campaigns)) throw new TypeError("invalid_expiry_worker_result");
  return Object.freeze({
    processed: campaigns.length,
    campaignIds: Object.freeze(campaigns.map((campaign) => campaign.id)),
    cutoff: cutoff.toISOString(),
    hasMore: campaigns.length === batchSize,
  });
}
