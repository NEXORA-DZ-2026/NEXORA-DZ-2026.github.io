/**
 * Campaign time-window contract. The branded creative remains branded for
 * the full campaign; distribution stops automatically at the exclusive end.
 * This module defines policy only; a scheduler/ads connector must enforce it.
 */
function instant(value, code) {
  const hasOffset = typeof value === "string" &&
    (value.endsWith("Z") || /[+-][0-9]{2}:[0-9]{2}$/.test(value));
  if (!hasOffset) throw new TypeError(code);
  const parsed = Date.parse(value);
  if (!Number.isFinite(parsed)) throw new TypeError(code);
  return parsed;
}

export function createPromotionLifecycle({ startsAt, endsAt }) {
  const start = instant(startsAt, "invalid_promotion_start");
  const end = instant(endsAt, "invalid_promotion_end");
  if (end <= start) throw new TypeError("promotion_end_must_follow_start");
  return Object.freeze({
    startsAt: new Date(start).toISOString(),
    endsAt: new Date(end).toISOString(),
    brandingRequired: true,
    keepBrandingUntilEnd: true,
    stopDistributionAtEnd: true,
    originalCreativeMustRemainUnmodified: true,
  });
}

export function getPromotionLifecycleState(lifecycle, now) {
  if (!lifecycle || typeof lifecycle !== "object") throw new TypeError("promotion_lifecycle_required");
  const start = instant(lifecycle.startsAt, "invalid_promotion_start");
  const end = instant(lifecycle.endsAt, "invalid_promotion_end");
  const current = typeof now === "string" ? instant(now, "invalid_promotion_now") : now;
  if (!Number.isFinite(current)) throw new TypeError("invalid_promotion_now");
  const status = current < start ? "scheduled" : current < end ? "active" : "expired";
  return Object.freeze({
    status,
    brandingRequired: true,
    distributionAllowed: status === "active",
    stopDistribution: status === "expired",
  });
}
