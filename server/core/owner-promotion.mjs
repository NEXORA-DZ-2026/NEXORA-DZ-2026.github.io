const OWNER_ROLES = new Set(["owner", "platform_owner", "super_admin"]);
const INTERNAL_CONTENT_TYPES = new Set(["video", "page", "post", "account"]);
const INTERNAL_PLACEMENTS = new Set(["feed", "stories", "video_feed", "stores"]);
const EXTERNAL_PLATFORMS = new Set([
  "tiktok", "instagram", "facebook", "youtube", "snapchat", "linkedin",
  "pinterest", "x", "threads", "telegram", "website",
]);
const CAMPAIGN_KINDS = new Set(["nexora_brand", "internal_content"]);
const OBJECTIVES = new Set(["reach", "video_views", "profile_visits", "website_visits", "app_installs", "engagement", "leads", "sales"]);
const CURRENCIES = new Set(["DZD", "EUR", "USD", "GBP"]);

function assert(condition, code) { if (!condition) throw new TypeError(code); }
function boundedId(value, code) {
  assert(typeof value === "string" && /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(value), code);
  return value;
}
function date(value, code) {
  assert(typeof value === "string" && (value.endsWith("Z") || /[+-][0-9]{2}:[0-9]{2}$/.test(value)), code);
  const n = Date.parse(value);
  assert(Number.isFinite(n), code);
  return new Date(n).toISOString();
}
function ownerPrincipal(principal) {
  assert(principal && typeof principal.subject === "string", "authenticated_owner_required");
  const roles = Array.isArray(principal.roles) ? principal.roles : [];
  assert(roles.some((role) => OWNER_ROLES.has(role)), "owner_role_required");
  return principal.subject;
}

/**
 * Creates a reviewable owner campaign. It does not publish, spend or bypass
 * the platform's official API/OAuth, account permissions, ad policies or billing.
 * targetResolver must read the selected NEXORA entity from trusted storage.
 */
export async function createOwnerPromotionCampaign({
  principal, input, targetResolver,
}) {
  const ownerId = ownerPrincipal(principal);
  assert(input && typeof input === "object" && !Array.isArray(input), "owner_campaign_input_required");
  assert(CAMPAIGN_KINDS.has(input.kind), "unsupported_owner_campaign_kind");
  assert(Array.isArray(input.platforms) && input.platforms.length > 0 && input.platforms.length <= EXTERNAL_PLATFORMS.size, "owner_campaign_platforms_required");
  const platforms = [...new Set(input.platforms)];
  assert(platforms.length === input.platforms.length, "duplicate_owner_campaign_platform");
  for (const platform of platforms) assert(EXTERNAL_PLATFORMS.has(platform), "unsupported_owner_campaign_platform");
  assert(Number.isInteger(input.durationDays) && input.durationDays >= 3 && input.durationDays <= 90, "invalid_owner_campaign_duration");
  assert(OBJECTIVES.has(input.objective), "unsupported_owner_campaign_objective");
  assert(Number.isSafeInteger(input.externalAdSpendMinorUnits) && input.externalAdSpendMinorUnits >= 0 && input.externalAdSpendMinorUnits <= 100_000_000_000, "invalid_external_ad_spend");
  assert(CURRENCIES.has(input.currency), "unsupported_owner_campaign_currency");
  const startsAt = date(input.startsAt, "invalid_owner_campaign_start");
  const endsAt = date(input.endsAt, "invalid_owner_campaign_end");
  assert(Date.parse(endsAt) > Date.parse(startsAt), "owner_campaign_end_must_follow_start");
  let target = null;
  if (input.kind === "nexora_brand") {
    assert(input.target == null, "nexora_brand_campaign_does_not_accept_content_target");
    assert(typeof input.creativeAssetId === "string" && input.creativeAssetId.length > 0 && input.creativeAssetId.length <= 200, "nexora_brand_creative_required");
  } else {
    assert(input.target && INTERNAL_CONTENT_TYPES.has(input.target.type), "unsupported_internal_content_type");
    const targetId = boundedId(input.target.id, "invalid_internal_content_id");
    assert(typeof targetResolver === "function", "trusted_content_resolver_required");
    target = await targetResolver({ type: input.target.type, id: targetId });
    assert(target && target.exists === true && target.status !== "deleted", "internal_content_not_found");
    assert(target.promotable === true, "internal_content_not_promotable");
  }
  const placements = input.internalPlacements ?? [];
  assert(Array.isArray(placements), "invalid_internal_placements");
  const uniquePlacements = [...new Set(placements)];
  assert(uniquePlacements.length === placements.length && uniquePlacements.every((p) => INTERNAL_PLACEMENTS.has(p)), "unsupported_internal_placement");
  if (platforms.includes("website")) {
    assert(typeof input.websiteDestination === "string" && /^https:\/\//i.test(input.websiteDestination), "https_website_destination_required");
  }
  const externalPlatformCampaign = platforms.some((p) => p !== "website");
  return Object.freeze({
    id: boundedId(input.campaignId, "invalid_owner_campaign_id"),
    ownerId,
    kind: input.kind,
    target: input.kind === "internal_content" ? Object.freeze({ type: input.target.type, id: input.target.id }) : null,
    creativeAssetId: input.kind === "nexora_brand" ? input.creativeAssetId : null,
    platforms: Object.freeze(platforms),
    internalPlacements: Object.freeze(uniquePlacements),
    objective: input.objective,
    durationDays: input.durationDays,
    startsAt,
    endsAt,
    currency: input.currency,
    externalAdSpendMinorUnits: externalPlatformCampaign ? input.externalAdSpendMinorUnits : 0,
    nexoraInternalMediaSpendMinorUnits: 0,
    externalPlatformAuthorizationRequired: externalPlatformCampaign,
    status: "awaiting_owner_review",
    accountConnectionRequired: externalPlatformCampaign,
    spendAuthorized: false,
    launchAuthorized: false,
    requiresOfficialPlatformAuthorization: externalPlatformCampaign,
    createdAt: new Date().toISOString(),
  });
}

export const OWNER_PROMOTION_CONTENT_TYPES = Object.freeze([...INTERNAL_CONTENT_TYPES]);
export const OWNER_PROMOTION_PLATFORMS = Object.freeze([...EXTERNAL_PLATFORMS]);
export const OWNER_PROMOTION_INTERNAL_PLACEMENTS = Object.freeze([...INTERNAL_PLACEMENTS]);
