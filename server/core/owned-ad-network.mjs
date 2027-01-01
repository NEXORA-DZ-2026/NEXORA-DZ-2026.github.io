const PLACEMENTS = new Set(["feed", "stories", "video_feed", "stores"]);
const ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;

function assert(condition, code) {
  if (!condition) throw new TypeError(code);
}
function timestamp(value, code) {
  const parsed = typeof value === "number" ? value : Date.parse(value);
  assert(Number.isFinite(parsed), code);
  return parsed;
}
function normalizedList(value, allowed, code) {
  assert(Array.isArray(value) && value.length > 0, code);
  const result = [...new Set(value)];
  assert(result.length === value.length && result.every((item) => allowed.has(item)), code);
  return result;
}

/**
 * NEXORA-owned inventory only. This policy never buys external media,
 * guarantees reach, or spends an external-platform budget.
 */
export function createOwnedNetworkCampaign(input) {
  assert(input && typeof input === "object" && !Array.isArray(input), "owned_campaign_required");
  assert(typeof input.id === "string" && ID.test(input.id), "invalid_campaign_id");
  assert(typeof input.ownerId === "string" && ID.test(input.ownerId), "invalid_campaign_owner");
  assert(input.paymentStatus === "paid" && input.paymentVerifiedAt, "owned_campaign_payment_not_verified");
  timestamp(input.paymentVerifiedAt, "invalid_payment_verification_time");
  assert(input.creative?.approved === true, "owned_campaign_creative_not_approved");
  assert(input.creative?.brandingApplied === true && input.creative?.brandingEmbedded === true, "owned_campaign_nexora_branding_required");
  assert(typeof input.creative.sha256 === "string" && /^[a-f0-9]{64}$/i.test(input.creative.sha256), "owned_campaign_creative_hash_required");
  const placements = normalizedList(input.placements, PLACEMENTS, "invalid_owned_campaign_placements");
  const startsAt = timestamp(input.startsAt, "invalid_owned_campaign_start");
  const endsAt = timestamp(input.endsAt, "invalid_owned_campaign_end");
  assert(endsAt > startsAt, "owned_campaign_end_must_follow_start");
  assert(Number.isSafeInteger(input.dailyFrequencyCap) && input.dailyFrequencyCap >= 1 && input.dailyFrequencyCap <= 20, "invalid_daily_frequency_cap");
  assert(Number.isSafeInteger(input.dailyImpressionTarget) && input.dailyImpressionTarget >= 1, "invalid_daily_impression_target");
  const targeting = input.targeting ?? {};
  for (const key of ["countries", "regions", "languages"]) {
    if (targeting[key] !== undefined) {
      assert(Array.isArray(targeting[key]) && targeting[key].length <= 100 && targeting[key].every((v) => typeof v === "string" && v.trim().length > 0 && v.length <= 80), "invalid_owned_campaign_targeting");
    }
  }
  return Object.freeze({
    id: input.id, ownerId: input.ownerId, placements: Object.freeze(placements),
    targeting: Object.freeze({
      countries: Object.freeze([...(targeting.countries ?? [])]),
      regions: Object.freeze([...(targeting.regions ?? [])]),
      languages: Object.freeze([...(targeting.languages ?? [])]),
    }),
    startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString(),
    dailyFrequencyCap: input.dailyFrequencyCap, dailyImpressionTarget: input.dailyImpressionTarget,
    creative: Object.freeze({ ...input.creative, sha256: input.creative.sha256.toLowerCase() }),
    paymentStatus: "paid", distributionChannel: "nexora_owned_inventory",
    externalPlatformSpendMinorUnits: 0, status: "approved_for_internal_distribution",
  });
}

function matchesTargeting(campaign, viewer) {
  const t = campaign.targeting;
  if (t.countries.length && !t.countries.includes(viewer.country)) return false;
  if (t.regions.length && !t.regions.includes(viewer.region)) return false;
  if (t.languages.length && !t.languages.includes(viewer.language)) return false;
  return true;
}

/**
 * Selects eligible campaigns using least-delivered-first pacing. delivery
 * must contain trusted server-side counters, not values supplied by a client.
 */
export function selectOwnedNetworkAds({ campaigns, placement, viewer, now, delivery = {}, maxAds = 1 }) {
  assert(Array.isArray(campaigns), "owned_campaigns_required");
  assert(PLACEMENTS.has(placement), "invalid_owned_network_placement");
  assert(viewer && typeof viewer.id === "string" && ID.test(viewer.id), "invalid_owned_network_viewer");
  assert(Number.isSafeInteger(maxAds) && maxAds >= 1 && maxAds <= 10, "invalid_owned_network_result_limit");
  const current = timestamp(now, "invalid_owned_network_now");
  const eligible = campaigns.filter((campaign) => {
    if (!campaign || campaign.status !== "approved_for_internal_distribution" || campaign.paymentStatus !== "paid") return false;
    if (campaign.distributionChannel !== "nexora_owned_inventory" || !campaign.placements.includes(placement)) return false;
    if (current < Date.parse(campaign.startsAt) || current >= Date.parse(campaign.endsAt)) return false;
    if (!matchesTargeting(campaign, viewer)) return false;
    const stats = delivery[campaign.id] ?? {};
    if ((stats.viewerImpressionsToday ?? 0) >= campaign.dailyFrequencyCap) return false;
    if ((stats.impressionsToday ?? 0) >= campaign.dailyImpressionTarget) return false;
    return true;
  });
  eligible.sort((a, b) => {
    const aStats = delivery[a.id] ?? {}, bStats = delivery[b.id] ?? {};
    const aPace = (aStats.impressionsToday ?? 0) / a.dailyImpressionTarget;
    const bPace = (bStats.impressionsToday ?? 0) / b.dailyImpressionTarget;
    return aPace - bPace || Date.parse(a.startsAt) - Date.parse(b.startsAt) || a.id.localeCompare(b.id);
  });
  return Object.freeze(eligible.slice(0, maxAds));
}

/**
 * Validates an impression before it is recorded. The caller must additionally
 * enforce an atomic server-side deduplication key (campaign, viewer, day).
 */
export function validateOwnedNetworkImpression({ campaign, viewerId, placement, visibleRatio, visibleMs, now }) {
  assert(campaign?.distributionChannel === "nexora_owned_inventory", "not_nexora_owned_inventory");
  assert(campaign.status === "approved_for_internal_distribution" && campaign.paymentStatus === "paid", "owned_campaign_not_deliverable");
  assert(typeof viewerId === "string" && ID.test(viewerId), "invalid_impression_viewer");
  assert(campaign.placements.includes(placement), "impression_placement_not_authorized");
  const current = timestamp(now, "invalid_impression_time");
  assert(current >= Date.parse(campaign.startsAt) && current < Date.parse(campaign.endsAt), "owned_campaign_outside_paid_window");
  assert(typeof visibleRatio === "number" && visibleRatio >= 0.5 && visibleRatio <= 1, "impression_not_viewable");
  assert(Number.isSafeInteger(visibleMs) && visibleMs >= 1000, "impression_view_duration_too_short");
  return Object.freeze({
    event: "impression", billable: true, campaignId: campaign.id, viewerId, placement,
    observedAt: new Date(current).toISOString(), billingSource: "nexora_owned_campaign_fee",
    externalPlatformSpendMinorUnits: 0,
  });
}

/** Internal inventory revenue is NEXORA service revenue, never external ad spend. */
export function summarizeOwnedNetworkRevenue({ campaignFeeMinorUnits, creatorPayoutMinorUnits = 0 }) {
  for (const [key, value] of Object.entries({ campaignFeeMinorUnits, creatorPayoutMinorUnits })) {
    assert(Number.isSafeInteger(value) && value >= 0 && value <= 100_000_000_000, "invalid_owned_network_amount:" + key);
  }
  assert(creatorPayoutMinorUnits <= campaignFeeMinorUnits, "creator_payout_exceeds_campaign_fee");
  return Object.freeze({
    grossCampaignRevenueMinorUnits: campaignFeeMinorUnits,
    creatorPayoutMinorUnits,
    nexoraNetRevenueMinorUnits: campaignFeeMinorUnits - creatorPayoutMinorUnits,
    externalPlatformSpendMinorUnits: 0,
    revenueSource: "nexora_owned_inventory",
  });
}
