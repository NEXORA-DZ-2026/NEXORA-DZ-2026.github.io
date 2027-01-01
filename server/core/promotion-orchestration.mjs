import { createCampaignRequest, validateCampaignApproval } from "./campaign-intake.mjs";
import { createCampaignQuote } from "./campaign-pricing.mjs";
import { createPromotionBrandingSpec, verifyPromotionBranding } from "./promotion-branding.mjs";
import { createPromotionLifecycle, getPromotionLifecycleState } from "./promotion-lifecycle.mjs";

function assert(condition, code) {
  if (!condition) throw new TypeError(code);
}

/**
 * Creates a reviewable order record. This module is intentionally side-effect
 * free: it does not write to Supabase, accept payments, or call ad platforms.
 */
export function createPromotionOrder(input) {
  const request = createCampaignRequest(input);
  const quote = createCampaignQuote({
    campaignType: input.campaignType,
    durationDays: input.durationDays,
    platforms: request.platforms,
    currency: input.currency,
    adSpendMinorUnits: input.budgetMinorUnits,
    rateCard: input.rateCard,
  });
  const branding = createPromotionBrandingSpec({
    logoAssetId: input.logoAssetId ?? "nexora-icon-192",
    position: input.logoPosition ?? "top_left",
  });
  return Object.freeze({
    orderVersion: 1,
    request,
    quote,
    branding,
    customerAcceptedQuote: false,
    creative: null,
    payment: Object.freeze({ status: "not_authorized", verifiedAt: null, reference: null }),
    platformAuthorization: Object.freeze({ status: "not_connected", authorizedPlatforms: Object.freeze([]) }),
    lifecycle: null,
    status: "awaiting_customer_acceptance",
    spendAuthorized: false,
    launchAuthorized: false,
  });
}

export function acceptPromotionQuote(order, acceptance) {
  assert(order && order.status === "awaiting_customer_acceptance", "promotion_not_awaiting_customer_acceptance");
  assert(acceptance && acceptance.accepted === true, "customer_quote_acceptance_required");
  assert(typeof acceptance.acceptedAt === "string" && Number.isFinite(Date.parse(acceptance.acceptedAt)), "customer_acceptance_timestamp_required");
  const approval = validateCampaignApproval(order.request, acceptance.approval);
  return Object.freeze({
    ...order,
    customerAcceptedQuote: true,
    customerAcceptedAt: acceptance.acceptedAt,
    approval,
    status: "awaiting_branded_creative",
    spendAuthorized: false,
    launchAuthorized: false,
  });
}

export function attachPromotionalCreative(order, renderMetadata) {
  assert(order && order.status === "awaiting_branded_creative", "promotion_not_awaiting_creative");
  const verified = verifyPromotionBranding(renderMetadata, order.branding.logoAssetId);
  assert(renderMetadata.creatorReviewRequired === true, "creator_review_required");
  assert(typeof renderMetadata.outputSha256 === "string" && /^[a-f0-9]{64}$/i.test(renderMetadata.outputSha256), "creative_output_hash_required");
  return Object.freeze({
    ...order,
    creative: Object.freeze({
      ...verified,
      outputSha256: renderMetadata.outputSha256.toLowerCase(),
      outputBytes: Number.isSafeInteger(renderMetadata.outputBytes) ? renderMetadata.outputBytes : null,
      creatorReviewRequired: true,
      creatorApproved: false,
      originalCreativeMustRemainUnmodified: true,
    }),
    status: "awaiting_creator_review",
    spendAuthorized: false,
    launchAuthorized: false,
  });
}

export function approvePromotionalCreative(order, approval) {
  assert(order && order.status === "awaiting_creator_review" && order.creative, "promotion_not_awaiting_creator_review");
  assert(approval && approval.approved === true, "creator_approval_required");
  assert(typeof approval.approvedAt === "string" && Number.isFinite(Date.parse(approval.approvedAt)), "creator_approval_timestamp_required");
  return Object.freeze({
    ...order,
    creative: Object.freeze({ ...order.creative, creatorApproved: true, creatorApprovedAt: approval.approvedAt }),
    status: "awaiting_payment_and_platform_authorization",
    spendAuthorized: false,
    launchAuthorized: false,
  });
}

/**
 * Scheduling is permitted only after separately verified payment and official
 * platform authorization. This still returns a schedule record; it never
 * publishes or starts a real advertisement.
 */
export function schedulePromotion(order, { paymentVerifiedAt, paymentReference, authorizedPlatforms, startsAt, endsAt }) {
  assert(order && order.status === "awaiting_payment_and_platform_authorization", "promotion_not_ready_for_scheduling");
  assert(order.customerAcceptedQuote === true, "customer_quote_not_accepted");
  assert(order.creative?.creatorApproved === true, "branded_creative_not_approved");
  assert(typeof paymentVerifiedAt === "string" && Number.isFinite(Date.parse(paymentVerifiedAt)), "payment_verification_required");
  assert(typeof paymentReference === "string" && paymentReference.trim().length >= 4 && paymentReference.length <= 160, "payment_reference_required");
  assert(Array.isArray(authorizedPlatforms) && authorizedPlatforms.length > 0, "platform_authorization_required");
  const allowed = new Set(order.request.platforms);
  assert(authorizedPlatforms.every(platform => allowed.has(platform)), "unauthorized_campaign_platform");
  assert(order.request.platforms.every(platform => authorizedPlatforms.includes(platform)), "all_campaign_platforms_must_be_authorized");
  const lifecycle = createPromotionLifecycle({ startsAt, endsAt });
  const minimumEnd = Date.parse(startsAt) + order.request.durationDays * 86_400_000;
  assert(Date.parse(endsAt) >= minimumEnd, "promotion_window_shorter_than_purchased_duration");
  return Object.freeze({
    ...order,
    payment: Object.freeze({ status: "verified", verifiedAt: paymentVerifiedAt, reference: paymentReference }),
    platformAuthorization: Object.freeze({ status: "authorized", authorizedPlatforms: Object.freeze([...authorizedPlatforms]) }),
    lifecycle,
    status: "scheduled",
    spendAuthorized: false,
    launchAuthorized: false,
    distributionRequiresExternalScheduler: true,
  });
}

export function getPromotionOrderRuntimeState(order, now) {
  assert(order && order.lifecycle, "promotion_not_scheduled");
  const state = getPromotionLifecycleState(order.lifecycle, now);
  return Object.freeze({
    ...state,
    status: state.status,
    brandingRequired: true,
    creativeHash: order.creative?.outputSha256 ?? null,
    originalCreativeMustRemainUnmodified: true,
    externalSchedulerRequired: true,
    launchAuthorized: false,
  });
}
