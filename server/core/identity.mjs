const BEARER_PATTERN = /^Bearer ([A-Za-z0-9._~+\/-]+=*)$/;

function isNonEmptyString(value) {
  return typeof value === "string" && value.trim().length > 0;
}

export function readBearerToken(authorizationHeader) {
  if (typeof authorizationHeader !== "string") return null;
  const match = BEARER_PATTERN.exec(authorizationHeader);
  return match ? match[1] : null;
}

export function validateVerifiedClaims(claims) {
  if (!claims || typeof claims !== "object" || Array.isArray(claims)) {
    return null;
  }

  if (!isNonEmptyString(claims.sub) || !isNonEmptyString(claims.tenant_id)) {
    return null;
  }

  if (!Array.isArray(claims.roles) ||
      !claims.roles.every((role) => isNonEmptyString(role))) {
    return null;
  }

  return Object.freeze({
    subject: claims.sub,
    tenantId: claims.tenant_id,
    roles: Object.freeze([...new Set(claims.roles)]),
  });
}

// verifyAccessToken MUST perform signature, issuer, audience, expiry and
// not-before validation with a trusted, configured identity provider.
// This module deliberately does not implement token cryptography.
export async function authenticateRequest(request, verifyAccessToken) {
  const token = readBearerToken(request.headers?.authorization);
  if (!token || typeof verifyAccessToken !== "function") {
    return { ok: false, reason: "unauthorized" };
  }

  try {
    const verifiedClaims = await verifyAccessToken(token);
    const principal = validateVerifiedClaims(verifiedClaims);
    if (!principal) return { ok: false, reason: "unauthorized" };
    return { ok: true, principal };
  } catch {
    return { ok: false, reason: "unauthorized" };
  }
}

export function authorizeTenant(principal, requestedTenantId) {
  return Boolean(
    principal &&
    isNonEmptyString(principal.subject) &&
    isNonEmptyString(principal.tenantId) &&
    isNonEmptyString(requestedTenantId) &&
    principal.tenantId === requestedTenantId
  );
}

export function authorizeRole(principal, requiredRole) {
  return Boolean(
    principal &&
    isNonEmptyString(requiredRole) &&
    Array.isArray(principal.roles) &&
    principal.roles.includes(requiredRole)
  );
}
