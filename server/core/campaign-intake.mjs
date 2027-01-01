const PLATFORM_HOSTS = Object.freeze({
  tiktok: ["tiktok.com"], instagram: ["instagram.com"],
  facebook: ["facebook.com", "fb.watch"], youtube: ["youtube.com", "youtu.be"],
  snapchat: ["snapchat.com"], linkedin: ["linkedin.com"],
  pinterest: ["pinterest.com"], x: ["x.com", "twitter.com"],
  threads: ["threads.net"], telegram: ["t.me", "telegram.me"],
});
const OBJECTIVES = new Set(["profile_visits", "video_views", "reach", "website_visits", "app_installs", "leads", "messages", "sales"]);
const CURRENCIES = new Set(["DZD", "EUR", "USD", "GBP", "CAD", "AUD"]);
const ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
function assert(condition, code) { if (!condition) throw new TypeError(code); }
function isPrivateIpv4(host) {
  const p = host.split(".").map(Number);
  if (p.length !== 4 || p.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  return p[0] === 0 || p[0] === 10 || p[0] === 127 ||
    (p[0] === 169 && p[1] === 254) || (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
    (p[0] === 192 && p[1] === 168) || p[0] >= 224;
}
function isBlockedHost(hostname) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (host.includes(":")) return host === "::" || host === "::1" || host.startsWith("fc") || host.startsWith("fd") || host.startsWith("fe80:");
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return isPrivateIpv4(host);
  return false;
}
function platformForHost(hostname) {
  const host = hostname.toLowerCase().replace(/^www\./, "").replace(/^m\./, "");
  return Object.entries(PLATFORM_HOSTS).find(([, domains]) => domains.some((domain) => host === domain || host.endsWith("." + domain)))?.[0] ?? null;
}
/**
 * Syntax/classification only. Before fetching a submitted URL, production must
 * resolve every redirect hop, reject private/reserved IPs after DNS resolution,
 * and enforce network egress controls to prevent SSRF/rebinding.
 */
export function validateCampaignDestination(destinationUrl) {
  assert(typeof destinationUrl === "string" && destinationUrl.length <= 2048, "invalid_destination_url");
  let parsed;
  try { parsed = new URL(destinationUrl); } catch { throw new TypeError("invalid_destination_url"); }
  assert(parsed.protocol === "https:", "https_destination_required");
  assert(!parsed.username && !parsed.password, "destination_credentials_forbidden");
  assert(!parsed.port || parsed.port === "443", "destination_port_forbidden");
  assert(!isBlockedHost(parsed.hostname), "blocked_destination_host");
  assert(parsed.hostname.includes(".") || parsed.hostname === "youtu.be" || parsed.hostname === "t.me", "invalid_destination_host");
  const platform = platformForHost(parsed.hostname);
  return Object.freeze({
    url: parsed.toString(), hostname: parsed.hostname.toLowerCase(),
    destinationType: platform ? "social_destination" : "website_or_landing_page",
    detectedPlatform: platform, requiresRedirectSafetyCheck: true,
    requiresDestinationRightsConfirmation: true,
  });
}
/** Creates a reviewable request only; it never spends, publishes, or launches. */
export function createCampaignRequest(input) {
  assert(input && typeof input === "object" && !Array.isArray(input), "campaign_input_required");
  assert(typeof input.requesterId === "string" && ID_PATTERN.test(input.requesterId), "invalid_requester_id");
  const destination = validateCampaignDestination(input.destinationUrl);
  assert(Array.isArray(input.platforms) && input.platforms.length > 0 && input.platforms.length <= CAMPAIGN_SUPPORTED_PLATFORMS.length, "campaign_platforms_required");
  const platforms = [...new Set(input.platforms)];
  assert(platforms.length === input.platforms.length, "duplicate_campaign_platform");
  for (const platform of platforms) assert(CAMPAIGN_SUPPORTED_PLATFORMS.includes(platform), "unsupported_campaign_platform");
  assert(OBJECTIVES.has(input.objective), "unsupported_campaign_objective");
  assert(Number.isInteger(input.durationDays) && input.durationDays >= 1 && input.durationDays <= 90, "invalid_campaign_duration");
  assert(Number.isSafeInteger(input.budgetMinorUnits) && input.budgetMinorUnits >= 0 && input.budgetMinorUnits <= 100_000_000_000, "invalid_campaign_budget");
  assert(CURRENCIES.has(input.currency), "unsupported_campaign_currency");
  assert(input.rightsConfirmed === true, "destination_rights_confirmation_required");
  if (destination.detectedPlatform) assert(platforms.includes(destination.detectedPlatform), "destination_platform_not_selected");
  return Object.freeze({
    requesterId: input.requesterId, destination, platforms: Object.freeze(platforms),
    objective: input.objective, durationDays: input.durationDays,
    budget: Object.freeze({ minorUnits: input.budgetMinorUnits, currency: input.currency }),
    rightsConfirmed: true, status: "awaiting_customer_approval",
    approval: Object.freeze({ creativesApproved: false, platformsAndAudienceApproved: false, scheduleApproved: false, budgetApproved: false, approvedAt: null }),
    spendAuthorized: false, launchAuthorized: false,
    launchMethod: "official_platform_api_or_manual_handoff", estimate: null,
    createdAt: new Date().toISOString(),
  });
}
/** Even full approval only advances to eligibility review; no launch is performed. */
export function validateCampaignApproval(request, approval) {
  assert(request && request.status === "awaiting_customer_approval", "campaign_not_awaiting_approval");
  assert(approval && typeof approval === "object", "campaign_approval_required");
  for (const key of ["creativesApproved", "platformsAndAudienceApproved", "scheduleApproved", "budgetApproved"]) {
    assert(approval[key] === true, "campaign_" + key + "_required");
  }
  assert(typeof approval.approvedAt === "string" && Number.isFinite(Date.parse(approval.approvedAt)), "campaign_approval_timestamp_required");
  return Object.freeze({ status: "approved_for_platform_eligibility_review", spendAuthorized: false, launchAuthorized: false, approvedAt: approval.approvedAt });
}
export const CAMPAIGN_SUPPORTED_PLATFORMS = Object.freeze([...Object.keys(PLATFORM_HOSTS), "website"]);
