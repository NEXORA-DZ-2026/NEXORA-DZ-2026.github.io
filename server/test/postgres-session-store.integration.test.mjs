import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createPostgresSessionStore } from "../core/postgres-session-store.mjs";
import { createPersistentSessionManager } from "../core/persistent-sessions.mjs";

const databaseUrl = process.env.NEXORA_TEST_DATABASE_URL;

test("real PostgreSQL: survives manager restart and serializes concurrent refresh replay", {
  skip: !databaseUrl ? "Set NEXORA_TEST_DATABASE_URL to a dedicated disposable nexora_test database" : false,
}, async () => {
  const parsedDatabaseUrl = new URL(databaseUrl);
  assert.ok(
    ["127.0.0.1", "localhost", "::1"].includes(parsedDatabaseUrl.hostname),
    "Refusing to run integration tests against any non-local PostgreSQL host",
  );
  assert.equal(
    decodeURIComponent(parsedDatabaseUrl.pathname.slice(1)),
    "nexora_test",
    "Refusing to run integration tests unless the database name is exactly nexora_test",
  );

  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: databaseUrl, max: 8 });
  let sessionId;

  try {
    const identity = await pool.query("SELECT current_database() AS name");
    assert.equal(
      identity.rows?.[0]?.name,
      "nexora_test",
      "Refusing to run integration migration unless connected to the exact disposable test database",
    );

    const migration = await readFile(
      new URL("../migrations/001_session_store.sql", import.meta.url),
      "utf8",
    );
    await pool.query(migration);

    const storeAfterFirstBoot = createPostgresSessionStore(pool);
    const firstManager = createPersistentSessionManager({ store: storeAfterFirstBoot });
    const initial = await firstManager.createSession({
      sub: "integration-user",
      tenant_id: "integration-tenant",
      roles: ["member"],
    });
    sessionId = initial.sessionId;

    // A new manager instance represents a process restart. It must recover
    // authentication from PostgreSQL without any in-memory state from boot 1.
    const managerAfterRestart = createPersistentSessionManager({
      store: createPostgresSessionStore(pool),
    });
    assert.ok(await managerAfterRestart.authenticateAccessToken(initial.accessToken));

    const outcomes = await Promise.all([
      managerAfterRestart.refreshSession(initial.refreshToken),
      managerAfterRestart.refreshSession(initial.refreshToken),
    ]);
    assert.equal(outcomes.filter((item) => item.ok).length, 1);
    assert.equal(outcomes.filter((item) => !item.ok).length, 1);

    // Reuse detection revokes the entire token family, including the token
    // returned by the winning concurrent request.
    const winner = outcomes.find((item) => item.ok);
    assert.ok(winner);
    assert.equal(
      await managerAfterRestart.authenticateAccessToken(winner.session.accessToken),
      null,
    );
    assert.equal(
      (await managerAfterRestart.refreshSession(winner.session.refreshToken)).ok,
      false,
    );
  } finally {
    if (sessionId) {
      await pool.query("DELETE FROM nexora_core.sessions WHERE id = $1", [sessionId]);
    }
    await pool.end();
  }
});
