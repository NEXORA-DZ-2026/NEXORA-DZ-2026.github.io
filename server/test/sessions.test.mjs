import test from "node:test";
import assert from "node:assert/strict";
import { createSessionManager } from "../core/sessions.mjs";

const claims = {
  sub: "synthetic-user-7",
  tenant_id: "tenant-sandbox",
  roles: ["member"],
};

function managerWithClock() {
  let timestamp = 1_800_000_000_000;
  const manager = createSessionManager({
    now: () => timestamp,
    accessTtlMs: 1_000,
    refreshTtlMs: 10_000,
  });
  return {
    manager,
    advance: (ms) => { timestamp += ms; },
  };
}

test("session creation returns opaque tokens and verified identity", () => {
  const { manager } = managerWithClock();
  const session = manager.createSession(claims);
  assert.ok(session.sessionId);
  assert.equal(session.tokenType, "Bearer");
  assert.ok(session.accessToken.length >= 40);
  assert.ok(session.refreshToken.length >= 40);
  assert.notEqual(session.accessToken, session.refreshToken);
  assert.deepEqual(manager.authenticateAccessToken(session.accessToken), {
    subject: claims.sub,
    tenantId: claims.tenant_id,
    roles: ["member"],
    sessionId: session.sessionId,
  });
});

test("session creation rejects unverified or incomplete claims", () => {
  const { manager } = managerWithClock();
  assert.throws(() => manager.createSession(null), /verified principal/);
  assert.throws(() => manager.createSession({ sub: "x", roles: [] }), /verified principal/);
});

test("access token expires at its configured lifetime", () => {
  const { manager, advance } = managerWithClock();
  const session = manager.createSession(claims);
  advance(999);
  assert.ok(manager.authenticateAccessToken(session.accessToken));
  advance(1);
  assert.equal(manager.authenticateAccessToken(session.accessToken), null);
});

test("refresh rotates both tokens and consumes the old refresh token", () => {
  const { manager } = managerWithClock();
  const first = manager.createSession(claims);
  const rotated = manager.refreshSession(first.refreshToken);
  assert.equal(rotated.ok, true);
  assert.notEqual(rotated.session.refreshToken, first.refreshToken);
  assert.notEqual(rotated.session.accessToken, first.accessToken);
  assert.equal(manager.authenticateAccessToken(first.accessToken), null);
  assert.ok(manager.authenticateAccessToken(rotated.session.accessToken));
  assert.equal(manager.refreshSession(first.refreshToken).ok, false);
});

test("reuse of an old refresh token revokes the entire token family", () => {
  const { manager } = managerWithClock();
  const first = manager.createSession(claims);
  const second = manager.refreshSession(first.refreshToken).session;
  const reuse = manager.refreshSession(first.refreshToken);
  assert.equal(reuse.ok, false);
  assert.equal(manager.authenticateAccessToken(first.accessToken), null);
  assert.equal(manager.authenticateAccessToken(second.accessToken), null);
  assert.equal(manager.refreshSession(second.refreshToken).ok, false);
});

test("revoking a session invalidates access and refresh tokens", () => {
  const { manager } = managerWithClock();
  const session = manager.createSession(claims);
  assert.equal(manager.revokeSession(session.sessionId), true);
  assert.equal(manager.authenticateAccessToken(session.accessToken), null);
  assert.equal(manager.refreshSession(session.refreshToken).ok, false);
  assert.equal(manager.revokeSession("unknown-session"), false);
});

test("unknown and malformed refresh tokens are rejected", () => {
  const { manager } = managerWithClock();
  assert.equal(manager.refreshSession("not-a-real-token").ok, false);
  assert.equal(manager.refreshSession(undefined).ok, false);
});

test("refresh token cannot outlive its session", () => {
  const { manager, advance } = managerWithClock();
  const session = manager.createSession(claims);
  advance(10_000);
  assert.equal(manager.refreshSession(session.refreshToken).ok, false);
  assert.equal(manager.authenticateAccessToken(session.accessToken), null);
});

test("invalid token lifetimes are rejected", () => {
  assert.throws(() => createSessionManager({ accessTtlMs: 0 }));
  assert.throws(() => createSessionManager({ accessTtlMs: 5000, refreshTtlMs: 4000 }));
});
