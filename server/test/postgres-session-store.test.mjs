import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresSessionStore } from "../core/postgres-session-store.mjs";

function fakePool({ selectRows = [], rowCount = 1 } = {}) {
  const calls = [];
  const client = {
    async query(sql, values = []) {
      calls.push({ sql: sql.replace(/\s+/g, " ").trim(), values });
      if (/^SELECT r\.session_id/.test(sql.trim())) return { rows: selectRows };
      if (/^SELECT s\.id/.test(sql.trim())) return { rows: selectRows };
      return { rows: [], rowCount };
    },
    release() { calls.push({ sql: "RELEASE", values: [] }); },
  };
  return {
    calls,
    async connect() { return client; },
    async query(sql, values = []) {
      calls.push({ sql: sql.replace(/\s+/g, " ").trim(), values });
      return { rows: selectRows };
    },
  };
}

const hash = (char) => char.repeat(64);
const timestamp = new Date("2027-01-01T00:00:00.000Z");

test("PostgreSQL store requires a pool connection interface", () => {
  assert.throws(() => createPostgresSessionStore({}), /pool with connect/);
});

test("create persists only token digests and wraps writes in a transaction", async () => {
  const pool = fakePool();
  const store = createPostgresSessionStore(pool);
  await store.create({
    session: {
      id: "00000000-0000-4000-8000-000000000001",
      familyId: "00000000-0000-4000-8000-000000000002",
      subject: "synthetic",
      tenantId: "tenant-a",
      roles: ["member"],
      createdAt: timestamp,
      expiresAt: new Date(timestamp.getTime() + 10000),
      currentRefreshHash: hash("b"),
    },
    access: { tokenHash: hash("a"), expiresAt: new Date(timestamp.getTime() + 1000) },
    refresh: { tokenHash: hash("b"), expiresAt: new Date(timestamp.getTime() + 10000) },
  });
  assert.equal(pool.calls[0].sql, "BEGIN");
  assert.ok(pool.calls.some((call) => call.sql.startsWith("INSERT INTO nexora_core.sessions")));
  assert.ok(pool.calls.some((call) => call.sql.startsWith("INSERT INTO nexora_core.access_tokens")));
  assert.ok(pool.calls.some((call) => call.sql.startsWith("INSERT INTO nexora_core.refresh_tokens")));
  assert.equal(pool.calls.at(-2).sql, "COMMIT");
  assert.equal(pool.calls.at(-1).sql, "RELEASE");
  assert.ok(pool.calls.every((call) => !call.values.includes("raw-access-token")));
});

test("refresh replay revokes all sessions and tokens in the family transactionally", async () => {
  const pool = fakePool({
    selectRows: [{
      session_id: "session-1",
      family_id: "family-1",
      expires_at: new Date(timestamp.getTime() + 10000),
      state: "consumed",
      subject: "synthetic",
      tenant_id: "tenant-a",
      roles: ["member"],
      session_expires_at: new Date(timestamp.getTime() + 10000),
      revoked_at: null,
      current_refresh_hash: hash("b"),
    }],
  });
  const store = createPostgresSessionStore(pool);
  const result = await store.rotateRefresh({
    oldTokenHash: hash("a"),
    now: timestamp,
    access: { tokenHash: hash("c"), expiresAt: new Date(timestamp.getTime() + 1000) },
    refresh: { tokenHash: hash("d"), expiresAt: new Date(timestamp.getTime() + 10000) },
  });
  assert.deepEqual(result, { ok: false, reason: "invalid_refresh_token" });
  assert.ok(pool.calls.some((call) => call.sql.includes("UPDATE nexora_core.sessions SET revoked_at")));
  assert.ok(pool.calls.some((call) => call.sql.includes("UPDATE nexora_core.access_tokens")));
  assert.ok(pool.calls.some((call) => call.sql.includes("UPDATE nexora_core.refresh_tokens")));
  assert.equal(pool.calls.at(-2).sql, "COMMIT");
});

test("refresh selection locks the refresh row and session to serialize concurrent rotation", async () => {
  const pool = fakePool({ selectRows: [] });
  const store = createPostgresSessionStore(pool);
  await store.rotateRefresh({
    oldTokenHash: hash("a"),
    now: timestamp,
    access: { tokenHash: hash("c"), expiresAt: new Date(timestamp.getTime() + 1000) },
    refresh: { tokenHash: hash("d"), expiresAt: new Date(timestamp.getTime() + 10000) },
  });
  const select = pool.calls.find((call) => call.sql.startsWith("SELECT r.session_id"));
  assert.ok(select.sql.includes("FOR UPDATE OF r, s"));
});

test("access authentication uses parameterized digest lookup and checks expiry and revocation", async () => {
  const pool = fakePool();
  const store = createPostgresSessionStore(pool);
  const result = await store.authenticateAccess(hash("a"), timestamp);
  assert.equal(result, null);
  const query = pool.calls[0];
  assert.ok(query.sql.includes("a.revoked_at IS NULL"));
  assert.ok(query.sql.includes("a.expires_at > $2"));
  assert.ok(query.sql.includes("s.revoked_at IS NULL"));
  assert.ok(query.sql.includes("s.expires_at > $2"));
  assert.deepEqual(query.values, [hash("a"), timestamp]);
});

test("revoke updates session and both token classes in one transaction", async () => {
  const pool = fakePool();
  const store = createPostgresSessionStore(pool);
  const result = await store.revokeSession("session-1", timestamp);
  assert.equal(result, true);
  assert.ok(pool.calls.some((call) => call.sql.startsWith("UPDATE nexora_core.sessions")));
  assert.ok(pool.calls.some((call) => call.sql.startsWith("UPDATE nexora_core.access_tokens")));
  assert.ok(pool.calls.some((call) => call.sql.startsWith("UPDATE nexora_core.refresh_tokens")));
  assert.equal(pool.calls.at(-2).sql, "COMMIT");
});

test("invalid token digests are rejected before SQL execution", async () => {
  const pool = fakePool();
  const store = createPostgresSessionStore(pool);
  await assert.rejects(() => store.authenticateAccess("not-a-hash"), /SHA-256/);
  assert.equal(pool.calls.length, 0);
});
