import test from "node:test";
import assert from "node:assert/strict";
import { createPersistentSessionManager } from "../core/persistent-sessions.mjs";

const claims = { sub: "synthetic-user", tenant_id: "tenant-a", roles: ["member"] };
const digestPattern = /^[a-f0-9]{64}$/;

function memoryStore() {
  const sessions = new Map();
  const access = new Map();
  const refresh = new Map();
  return {
    sessions, access, refresh,
    async create({ session, access: a, refresh: r }) {
      sessions.set(session.id, { ...session, revokedAt: null });
      access.set(a.tokenHash, { sessionId: session.id, expiresAt: a.expiresAt, revokedAt: null });
      refresh.set(r.tokenHash, { sessionId: session.id, familyId: session.familyId, expiresAt: r.expiresAt, state: "active" });
    },
    async authenticateAccess(hash, now) {
      const token = access.get(hash);
      const session = token && sessions.get(token.sessionId);
      if (!token || token.revokedAt || token.expiresAt <= now || !session || session.revokedAt || session.expiresAt <= now) return null;
      return { sessionId: session.id, subject: session.subject, tenantId: session.tenantId, roles: [...session.roles] };
    },
    async rotateRefresh({ oldTokenHash, now, access: a, refresh: r }) {
      const token = refresh.get(oldTokenHash);
      if (!token) return { ok: false };
      const session = sessions.get(token.sessionId);
      if (token.state !== "active") {
        if (token.state === "consumed") {
          for (const s of sessions.values()) if (s.familyId === token.familyId) s.revokedAt = now;
          for (const a0 of access.values()) if (sessions.get(a0.sessionId)?.familyId === token.familyId) a0.revokedAt = now;
          for (const r0 of refresh.values()) if (r0.familyId === token.familyId) r0.state = "revoked";
        }
        return { ok: false };
      }
      if (!session || session.revokedAt || session.expiresAt <= now || token.expiresAt <= now) return { ok: false };
      token.state = "consumed";
      for (const a0 of access.values()) if (a0.sessionId === session.id) a0.revokedAt = now;
      access.set(a.tokenHash, { sessionId: session.id, expiresAt: a.expiresAt, revokedAt: null });
      refresh.set(r.tokenHash, { sessionId: session.id, familyId: session.familyId, expiresAt: r.expiresAt, state: "active" });
      return { ok: true, principal: { sessionId: session.id, subject: session.subject, tenantId: session.tenantId, roles: [...session.roles] }, sessionExpiresAt: session.expiresAt };
    },
    async revokeSession(id, now) {
      const session = sessions.get(id);
      if (!session || session.revokedAt) return false;
      session.revokedAt = now;
      for (const a of access.values()) if (a.sessionId === id) a.revokedAt = now;
      for (const r of refresh.values()) if (r.sessionId === id) r.state = "revoked";
      return true;
    },
  };
}

test("persistent manager stores only SHA-256 digests and returns opaque credentials", async () => {
  const store = memoryStore();
  const manager = createPersistentSessionManager({ store });
  const result = await manager.createSession(claims);
  assert.ok(result.accessToken.length >= 40);
  assert.ok(result.refreshToken.length >= 40);
  assert.ok([...store.access.keys()].every((key) => digestPattern.test(key)));
  assert.ok([...store.refresh.keys()].every((key) => digestPattern.test(key)));
  assert.ok(await manager.authenticateAccessToken(result.accessToken));
});

test("persistent manager rotates credentials and detects replay", async () => {
  const store = memoryStore();
  const manager = createPersistentSessionManager({ store });
  const first = await manager.createSession(claims);
  const second = await manager.refreshSession(first.refreshToken);
  assert.equal(second.ok, true);
  assert.notEqual(second.session.accessToken, first.accessToken);
  assert.equal(await manager.authenticateAccessToken(first.accessToken), null);
  assert.ok(await manager.authenticateAccessToken(second.session.accessToken));
  assert.equal((await manager.refreshSession(first.refreshToken)).ok, false);
  assert.equal(await manager.authenticateAccessToken(second.session.accessToken), null);
});

test("persistent manager revokes session credentials", async () => {
  const store = memoryStore();
  const manager = createPersistentSessionManager({ store });
  const session = await manager.createSession(claims);
  assert.equal(await manager.revokeSession(session.sessionId), true);
  assert.equal(await manager.authenticateAccessToken(session.accessToken), null);
  assert.equal((await manager.refreshSession(session.refreshToken)).ok, false);
});

test("persistent manager rejects invalid claims and malformed refresh tokens", async () => {
  const manager = createPersistentSessionManager({ store: memoryStore() });
  await assert.rejects(() => manager.createSession(null), /verified principal/);
  assert.equal((await manager.refreshSession("short")).ok, false);
});

test("persistent manager requires a complete store contract", () => {
  assert.throws(() => createPersistentSessionManager({ store: {} }), /durable session store/);
});
