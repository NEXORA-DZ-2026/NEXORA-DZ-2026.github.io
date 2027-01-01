import { createHash, randomBytes, randomUUID } from "node:crypto";
import { validateVerifiedClaims } from "./identity.mjs";

function digest(token) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}
function opaqueToken() {
  return randomBytes(32).toString("base64url");
}
function expiresAt(now, ttl) {
  return new Date(now + ttl);
}

export function createPersistentSessionManager({
  store,
  now = () => Date.now(),
  accessTtlMs = 5 * 60 * 1000,
  refreshTtlMs = 7 * 24 * 60 * 60 * 1000,
} = {}) {
  if (!store || typeof store.create !== "function" ||
      typeof store.authenticateAccess !== "function" ||
      typeof store.rotateRefresh !== "function" ||
      typeof store.revokeSession !== "function") {
    throw new TypeError("A compatible durable session store is required");
  }
  if (!Number.isSafeInteger(accessTtlMs) || accessTtlMs <= 0 ||
      !Number.isSafeInteger(refreshTtlMs) || refreshTtlMs <= accessTtlMs) {
    throw new TypeError("Invalid session token lifetimes");
  }

  async function createSession(verifiedClaims) {
    const principal = validateVerifiedClaims(verifiedClaims);
    if (!principal) throw new TypeError("A verified principal is required");
    const timestamp = now();
    const session = {
      id: randomUUID(),
      familyId: randomUUID(),
      subject: principal.subject,
      tenantId: principal.tenantId,
      roles: [...principal.roles],
      createdAt: new Date(timestamp),
      expiresAt: expiresAt(timestamp, refreshTtlMs),
    };
    const accessToken = opaqueToken();
    const refreshToken = opaqueToken();
    const accessExpiresAt = expiresAt(timestamp, accessTtlMs);
    const refreshExpiresAt = session.expiresAt;
    const accessHash = digest(accessToken);
    const refreshHash = digest(refreshToken);
    session.currentRefreshHash = refreshHash;

    await store.create({
      session,
      access: { tokenHash: accessHash, expiresAt: accessExpiresAt },
      refresh: { tokenHash: refreshHash, expiresAt: refreshExpiresAt },
    });

    return Object.freeze({
      sessionId: session.id,
      accessToken,
      accessExpiresAt: accessExpiresAt.getTime(),
      refreshToken,
      refreshExpiresAt: refreshExpiresAt.getTime(),
      tokenType: "Bearer",
    });
  }

  async function authenticateAccessToken(token) {
    if (typeof token !== "string" || token.length < 32) return null;
    return store.authenticateAccess(digest(token), new Date(now()));
  }

  async function refreshSession(token) {
    if (typeof token !== "string" || token.length < 32) {
      return { ok: false, reason: "invalid_refresh_token" };
    }
    const timestamp = now();
    const accessToken = opaqueToken();
    const refreshToken = opaqueToken();
    const result = await store.rotateRefresh({
      oldTokenHash: digest(token),
      now: new Date(timestamp),
      access: {
        tokenHash: digest(accessToken),
        expiresAt: expiresAt(timestamp, accessTtlMs),
      },
      refresh: {
        tokenHash: digest(refreshToken),
        // The store enforces the session's absolute expiry independently.
        expiresAt: expiresAt(timestamp, refreshTtlMs),
      },
    });
    if (!result.ok) return result;

    const sessionExpiry = result.sessionExpiresAt
      ? new Date(result.sessionExpiresAt).getTime()
      : timestamp + refreshTtlMs;
    const refreshExpiry = Math.min(timestamp + refreshTtlMs, sessionExpiry);
    return {
      ok: true,
      session: Object.freeze({
        sessionId: result.principal.sessionId,
        accessToken,
        accessExpiresAt: timestamp + accessTtlMs,
        refreshToken,
        refreshExpiresAt: refreshExpiry,
        tokenType: "Bearer",
      }),
    };
  }

  async function revokeSession(sessionId) {
    return store.revokeSession(sessionId, new Date(now()));
  }

  return Object.freeze({
    createSession,
    authenticateAccessToken,
    refreshSession,
    revokeSession,
  });
}
