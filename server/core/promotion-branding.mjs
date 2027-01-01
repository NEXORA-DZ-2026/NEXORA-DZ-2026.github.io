const POSITIONS = Object.freeze(["bottom_right", "bottom_left", "top_right", "top_left"]);

/**
 * Mandatory NEXORA branding contract for every promotional creative.
 * This is a render specification and verification gate, not a renderer.
 */
export function createPromotionBrandingSpec({ logoAssetId = "nexora-icon-192", position = "top_left" } = {}) {
  if (typeof logoAssetId !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$/.test(logoAssetId)) {
    throw new TypeError("valid_nexora_logo_asset_required");
  }
  if (!POSITIONS.includes(position)) throw new TypeError("unsupported_branding_position");
  return Object.freeze({
    required: true,
    brand: "NEXORA",
    logoAssetId,
    treatment: "small_subtle_overlay",
    position,
    maxWidthRatio: 0.08,
    opacity: 0.82,
    edgePaddingRatio: 0.025,
    respectPlatformSafeAreas: true,
    avoidFacesProductsCaptionsAndCallsToAction: true,
    mustBeEmbeddedInExport: true,
    verificationRequired: true,
    creatorReviewRequired: true,
  });
}

export function verifyPromotionBranding(renderMetadata, expectedLogoAssetId = "nexora-primary-mark") {
  if (!renderMetadata || typeof renderMetadata !== "object") throw new TypeError("promotion_render_metadata_required");
  if (renderMetadata.brandingApplied !== true) throw new TypeError("nexora_branding_missing");
  if (renderMetadata.brandingEmbedded !== true) throw new TypeError("nexora_branding_not_embedded");
  if (renderMetadata.logoAssetId !== expectedLogoAssetId) throw new TypeError("nexora_logo_asset_mismatch");
  if (renderMetadata.safeAreaChecked !== true) throw new TypeError("promotion_branding_safe_area_not_checked");
  return Object.freeze({ verified: true, brand: "NEXORA", logoAssetId: expectedLogoAssetId });
}
