const CAMPAIGN_TYPES = Object.freeze(["normal_post", "video", "full_page"]);
const MIN_DURATION_DAYS = 3;
const MAX_DURATION_DAYS = 90;

function assert(condition, code) {
  if (!condition) throw new TypeError(code);
}

function minorAmount(value, code) {
  assert(Number.isSafeInteger(value) && value >= 0 && value <= 100_000_000_000, code);
  return value;
}

/**
 * Calculates a transparent owner-controlled quote. Every fee is supplied by
 * the current owner rate card; missing platform rates fail closed. Platform
 * ad spend is kept separate from NEXORA service revenue.
 */
export function createCampaignQuote({ campaignType, durationDays, platforms, currency, adSpendMinorUnits, rateCard }) {
  assert(CAMPAIGN_TYPES.includes(campaignType), "unsupported_campaign_type");
  assert(Number.isInteger(durationDays) && durationDays >= MIN_DURATION_DAYS && durationDays <= MAX_DURATION_DAYS, "invalid_campaign_duration");
  assert(Array.isArray(platforms) && platforms.length > 0 && platforms.length <= 12, "campaign_platforms_required");
  const uniquePlatforms = [...new Set(platforms)];
  assert(uniquePlatforms.length === platforms.length && uniquePlatforms.every((p) => typeof p === "string" && /^[a-z][a-z0-9_]{1,31}$/.test(p)), "invalid_campaign_platforms");
  assert(typeof currency === "string" && /^[A-Z]{3}$/.test(currency), "invalid_campaign_currency");
  assert(rateCard && typeof rateCard === "object" && rateCard.currency === currency, "rate_card_currency_mismatch");
  const typeRate = rateCard.dailyServiceFeeMinorUnits?.[campaignType];
  const dailyServiceFee = minorAmount(typeRate, "campaign_service_rate_missing");
  const platformDailyRates = uniquePlatforms.map((platform) => {
    const amount = rateCard.platformDailyFeeMinorUnits?.[platform];
    return { platform, amount: minorAmount(amount, "platform_service_rate_missing:" + platform) };
  });
  const creativeProductionFee = minorAmount(
    rateCard.creativeProductionFeeMinorUnits?.[campaignType] ?? 0,
    "invalid_creative_production_fee",
  );
  const adSpend = minorAmount(adSpendMinorUnits, "invalid_ad_spend");
  const nexoraDailyServiceFee = dailyServiceFee * durationDays;
  const platformServiceFees = platformDailyRates.reduce((sum, item) => sum + item.amount * durationDays, 0);
  const nexoraServiceRevenue = nexoraDailyServiceFee + platformServiceFees + creativeProductionFee;
  const customerTotal = nexoraServiceRevenue + adSpend;
  for (const amount of [nexoraDailyServiceFee, platformServiceFees, nexoraServiceRevenue, customerTotal]) {
    assert(Number.isSafeInteger(amount), "campaign_quote_overflow");
  }
  return Object.freeze({
    status: "awaiting_customer_acceptance",
    campaignType,
    durationDays,
    platforms: Object.freeze(uniquePlatforms),
    currency,
    breakdown: Object.freeze({
      nexoraDailyServiceFee,
      platformServiceFees,
      creativeProductionFee,
      nexoraServiceRevenue,
      platformAdSpend: adSpend,
      customerTotal,
    }),
    rateCardVersion: typeof rateCard.version === "string" ? rateCard.version : null,
    paymentAuthorized: false,
    campaignLaunchAuthorized: false,
    requiresCustomerAcceptance: true,
  });
}

export const CAMPAIGN_TYPES_SUPPORTED = CAMPAIGN_TYPES;
export const CAMPAIGN_MIN_DURATION_DAYS = MIN_DURATION_DAYS;
