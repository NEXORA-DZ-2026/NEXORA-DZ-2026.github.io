import { createHash, randomBytes, randomUUID } from "node:crypto";
import { validateVerifiedClaims } from "./identity.mjs";

function digest(token) {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

function createOpaqueToken() {
  return randomBytes(32).toString("base64url");
}

export function createSessionManager({
  now = () => Date.now(),
  accessTtlMs = 5 * 60 * 1000,
  refreshTtlMs = 7 * 24 * 60 * 60 * 1000,
} = {}) {
  if (!Number.isSafeInteger(accessTtlMs) || accessTtlMs <= 0 ||
      !Number.isSafeInteger(refreshTtlMs) || refreshTtlMs <= accessTtlMs) {
    throw new TypeError("Invalid session token lifetimes");
  }

  // In-memory adapter for isolated tests only. Production requires a durable,
  // atomic store with transactions and shared state across server instances.
  const sessions = new Map();
  const accessTokens = new Map();
  const refreshTokens = new Map();

  function issueAccess(session) {
    const token = createOpaqueToken();
    const tokenHash = digest(token);
    const expiresAt = now() + accessTtlMs;
    accessTokens.set(tokenHash, {
      sessionId: session.id,
      expiresAt,
      revoked: false,
    });
    return { token, expiresAt };
  }

  function issueRefresh(session) {
    const token = createOpaqueToken();
    const tokenHash = digest(token);
    const expiresAt = now() + refreshTtlMs;
    refreshTokens.set(tokenHash, {
      sessionId: session.id,
      familyId: session.familyId,
      expiresAt,
      state: "active",
    });
    session.currentRefreshHash = tokenHash;
    return { token, expiresAt };
  }

  function publicSession(session, access, refresh) {
    return Object.freeze({
      sessionId: session.id,
      accessToken: access.token,
      accessExpiresAt: access.expiresAt,
      refreshToken: refresh.token,
      refreshExpiresAt: refresh.expiresAt,
      tokenType: "Bearer",
    });
  }

  function revokeFamily(familyId) {
    for (const session of sessions.values()) {
      if (session.familyId === familyId) session.revoked = true;
    }
    for (const record of accessTokens.values()) {
      const session = sessions.get(record.sessionId);
      if (session?.familyId === familyId) record.revoked = true;
    }
    for (const record of refreshTokens.values()) {
      if (record.familyId === familyId) record.state = "revoked";
    }
  }

  function createSession(verifiedClaims) {
    const principal = validateVerifiedClaims(verifiedClaims);
    if (!principal) throw new TypeError("A verified principal is required");

    const timestamp = now();
    const session = {
      id: randomUUID(),
      familyId: randomUUID(),
      subject: principal.subject,
      tenantId: principal.tenantId,
      roles: [...principal.roles],
      createdAt: timestamp,
      expiresAt: timestamp + refreshTtlMs,
      revoked: false,
      currentRefreshHash: null,
    };
    sessions.set(session.id, session);

    const access = issueAccess(session);
    const refresh = issueRefresh(session);
    return publicSession(session, access, refresh);
  }

  function authenticateAccessToken(token) {
    if (typeof token !== "string" || token.length < 32) return null;
    const record = accessTokens.get(digest(token));
    if (!record || record.revoked || record.expiresAt <= now()) return null;

    const session = sessions.get(record.sessionId);
    if (!session || session.revoked || session.expiresAt <= now()) return null;

    return Object.freeze({
      subject: session.subject,
      tenantId: session.tenantId,
      roles: Object.freeze([...session.roles]),
      sessionId: session.id,
    });
  }

  function refreshSession(token) {
    if (typeof token !== "string" || token.length < 32) {
      return { ok: false, reason: "invalid_refresh_token" };
    }

    const tokenHash = digest(token);
    const record = refreshTokens.get(tokenHash);
    if (!record) return { ok: false, reason: "invalid_refresh_token" };

    if (record.state !== "active") {
      // A consumed token being presented again is treated as refresh-token
      // reuse: revoke every session and token in that family.
      if (record.state === "consumed") revokeFamily(record.familyId);
      return { ok: false, reason: "invalid_refresh_token" };
    }

    if (record.expiresAt <= now()) {
      record.state = "revoked";
      return { ok: false, reason: "invalid_refresh_token" };
    }

    const session = sessions.get(record.sessionId);
    if (!session || session.revoked || session.expiresAt <= now() ||
        session.currentRefreshHash !== tokenHash) {
      revokeFamily(record.familyId);
      return { ok: false, reason: "invalid_refresh_token" };
    }

    record.state = "consumed";
    // Rotate the access credential too: only the newest access token remains valid.
    for (const accessRecord of accessTokens.values()) {
      if (accessRecord.sessionId === session.id) accessRecord.revoked = true;
    }
    const access = issueAccess(session);
    const refresh = issueRefresh(session);
    return { ok: true, session: publicSession(session, access, refresh) };
  }

  function revokeSession(sessionId) {
    const session = sessions.get(sessionId);
    if (!session) return false;
    session.revoked = true;
    for (const record of accessTokens.values()) {
      if (record.sessionId === sessionId) record.revoked = true;
    }
    for (const record of refreshTokens.values()) {
      if (record.sessionId === sessionId) record.state = "revoked";
    }
    return true;
  }

  return Object.freeze({
    createSession,
    authenticateAccessToken,
    refreshSession,
    revokeSession,
  });
}
