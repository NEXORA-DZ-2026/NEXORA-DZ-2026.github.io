import test from "node:test";
import assert from "node:assert/strict";
import { createNexoraServer } from "../core/server.mjs";

const verifyAccessToken = async (token) => {
  if (token !== "upstream-verified-token") throw new Error("invalid upstream token");
  return {
    sub: "synthetic-session-user",
    tenant_id: "tenant-session",
    roles: ["member"],
  };
};

async function withServer(run) {
  const server = createNexoraServer({ verifyAccessToken });
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    await run(base);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

async function exchange(base) {
  const response = await fetch(`${base}/v1/session/exchange`, {
    method: "POST",
    headers: { authorization: "Bearer upstream-verified-token" },
  });
  assert.equal(response.status, 201);
  return response.json();
}

test("session exchange requires a trusted upstream identity", async () => {
  await withServer(async (base) => {
    const denied = await fetch(`${base}/v1/session/exchange`, {
      method: "POST",
      headers: { authorization: "Bearer forged-token" },
    });
    assert.equal(denied.status, 401);
    const allowed = await exchange(base);
    assert.ok(allowed.accessToken);
    assert.ok(allowed.refreshToken);
    assert.ok(allowed.sessionId);
  });
});

test("session access token authenticates /me and tenant-scoped access", async () => {
  await withServer(async (base) => {
    const session = await exchange(base);
    const headers = { authorization: `Bearer ${session.accessToken}` };
    const me = await fetch(`${base}/v1/me`, { headers });
    const ownTenant = await fetch(`${base}/v1/tenants/tenant-session`, { headers });
    const otherTenant = await fetch(`${base}/v1/tenants/tenant-other`, { headers });

    assert.equal(me.status, 200);
    assert.equal((await me.json()).subject, "synthetic-session-user");
    assert.equal(ownTenant.status, 200);
    assert.equal(otherTenant.status, 403);
  });
});

test("refresh rotates tokens and invalidates the previous access token", async () => {
  await withServer(async (base) => {
    const first = await exchange(base);
    const refreshed = await fetch(`${base}/v1/session/refresh`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken: first.refreshToken }),
    });
    assert.equal(refreshed.status, 200);
    const second = await refreshed.json();
    assert.notEqual(first.refreshToken, second.refreshToken);
    assert.notEqual(first.accessToken, second.accessToken);

    const oldAccess = await fetch(`${base}/v1/me`, {
      headers: { authorization: `Bearer ${first.accessToken}` },
    });
    const newAccess = await fetch(`${base}/v1/me`, {
      headers: { authorization: `Bearer ${second.accessToken}` },
    });
    assert.equal(oldAccess.status, 401);
    assert.equal(newAccess.status, 200);
  });
});

test("reuse of a rotated refresh token revokes its entire session family", async () => {
  await withServer(async (base) => {
    const first = await exchange(base);
    const rotate = () => fetch(`${base}/v1/session/refresh`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken: first.refreshToken }),
    });
    const secondResponse = await rotate();
    assert.equal(secondResponse.status, 200);
    const second = await secondResponse.json();

    const replay = await rotate();
    assert.equal(replay.status, 401);
    const currentAccess = await fetch(`${base}/v1/me`, {
      headers: { authorization: `Bearer ${second.accessToken}` },
    });
    assert.equal(currentAccess.status, 401);
  });
});

test("session revocation invalidates access and refresh tokens", async () => {
  await withServer(async (base) => {
    const session = await exchange(base);
    const revoked = await fetch(`${base}/v1/session/revoke`, {
      method: "POST",
      headers: { authorization: `Bearer ${session.accessToken}` },
    });
    assert.equal(revoked.status, 200);
    assert.equal((await revoked.json()).revoked, true);

    const me = await fetch(`${base}/v1/me`, {
      headers: { authorization: `Bearer ${session.accessToken}` },
    });
    assert.equal(me.status, 401);
    const refresh = await fetch(`${base}/v1/session/refresh`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken: session.refreshToken }),
    });
    assert.equal(refresh.status, 401);
  });
});

test("refresh endpoint rejects malformed bodies and unsupported media types", async () => {
  await withServer(async (base) => {
    const wrongType = await fetch(`${base}/v1/session/refresh`, {
      method: "POST",
      body: "refreshToken=abc",
    });
    assert.equal(wrongType.status, 415);

    const invalidJson = await fetch(`${base}/v1/session/refresh`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    });
    assert.equal(invalidJson.status, 400);

    const invalidToken = await fetch(`${base}/v1/session/refresh`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken: "not-valid" }),
    });
    assert.equal(invalidToken.status, 401);
  });
});

test("revocation cannot be performed with an upstream provider token", async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/v1/session/revoke`, {
      method: "POST",
      headers: { authorization: "Bearer upstream-verified-token" },
    });
    assert.equal(response.status, 401);
  });
});
