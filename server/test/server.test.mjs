import test from "node:test";
import assert from "node:assert/strict";
import { createNexoraServer } from "../core/server.mjs";
import { createRateLimiter } from "../core/rate-limit.mjs";

async function withServer(run, options = {}) {
  const server = createNexoraServer(options);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });

  const address = server.address();
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    await run(baseUrl);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

test("health endpoint reports liveness without exposing runtime details", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/healthz`);
    const body = await response.json();

    assert.equal(response.status, 200);
    assert.equal(body.service, "nexora-core");
    assert.equal(body.status, "alive");
    assert.ok(body.requestId);
    assert.equal(response.headers.get("cache-control"), "no-store");
    assert.equal(response.headers.get("x-content-type-options"), "nosniff");
    assert.equal(response.headers.get("x-frame-options"), "DENY");
    assert.equal(response.headers.get("referrer-policy"), "no-referrer");
    assert.equal(response.headers.get("server"), null);
  });
});

test("readiness fails closed until dependencies are implemented and checked", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/readyz`);
    const body = await response.json();

    assert.equal(response.status, 503);
    assert.equal(body.status, "not_ready");
  });
});

test("unsupported paths return a structured 404", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/private-data`);
    const body = await response.json();

    assert.equal(response.status, 404);
    assert.equal(body.error, "not_found");
    assert.ok(body.requestId);
  });
});

test("health endpoint rejects unsupported methods", async () => {
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/healthz`, { method: "POST" });
    const body = await response.json();

    assert.equal(response.status, 405);
    assert.equal(response.headers.get("allow"), "GET, HEAD");
    assert.equal(body.error, "method_not_allowed");
  });
});

test("each response receives a distinct request identifier", async () => {
  await withServer(async (baseUrl) => {
    const first = await fetch(`${baseUrl}/healthz`);
    const second = await fetch(`${baseUrl}/healthz`);

    assert.ok(first.headers.get("x-request-id"));
    assert.ok(second.headers.get("x-request-id"));
    assert.notEqual(
      first.headers.get("x-request-id"),
      second.headers.get("x-request-id"),
    );
  });
});

test("session exchange endpoint is rate limited by transport peer", async () => {
  const rateLimiter = createRateLimiter({ maxRequests: 1, windowMs: 60_000 });
  await withServer(async (baseUrl) => {
    const first = await fetch(`${baseUrl}/v1/session/exchange`, { method: "POST" });
    const second = await fetch(`${baseUrl}/v1/session/exchange`, { method: "POST" });
    assert.equal(first.status, 401);
    assert.equal(second.status, 429);
    assert.equal(second.headers.get("retry-after"), "60");
    const body = await second.json();
    assert.equal(body.error, "rate_limited");
  }, { rateLimiter });
});

test("session refresh writes a metadata-only denied audit event", async () => {
  const events = [];
  const auditLogger = { record: async (event) => events.push(event) };
  const sessionManager = {
    refreshSession: async () => ({ ok: false, reason: "invalid_refresh_token" }),
  };
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/session/refresh`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken: "x".repeat(43) }),
    });
    assert.equal(response.status, 401);
    assert.equal(events.length, 1);
    assert.equal(events[0].event, "session_refresh");
    assert.equal(events[0].outcome, "denied");
    assert.ok(events[0].requestId);
    assert.equal("refreshToken" in events[0], false);
  }, { auditLogger, sessionManager });
});

test("refresh endpoint rejects malformed opaque token before store access", async () => {
  let calls = 0;
  const sessionManager = {
    refreshSession: async () => { calls += 1; return { ok: false }; },
  };
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/session/refresh`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ refreshToken: "not-a-valid-token" }),
    });
    const body = await response.json();
    assert.equal(response.status, 400);
    assert.equal(body.error, "invalid_refresh_token_format");
    assert.equal(calls, 0);
  }, { sessionManager });
});


test("owned ad impression endpoint fails closed without a trusted viewability verifier", async () => {
  const verifyAccessToken = async () => ({ sub: "viewer-1", tenant_id: "tenant-1", roles: ["member"] });
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/owned-ads/impressions`, {
      method: "POST",
      headers: { authorization: "Bearer verified-token", "content-type": "application/json" },
      body: JSON.stringify({
        campaignId: "123e4567-e89b-42d3-a456-426614174011",
        placement: "feed",
        proofToken: "p".repeat(48),
      }),
    });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).error, "owned_ad_viewability_verification_unavailable");
  }, { verifyAccessToken });
});

test("owned ad impression endpoint records only server-verified viewability", async () => {
  const calls = [];
  const verifyAccessToken = async () => ({ sub: "123e4567-e89b-42d3-a456-426614174012", tenant_id: "tenant-1", roles: ["member"] });
  const ownedAdNetwork = {
    recordImpression: async (input) => { calls.push(input); return { recorded: true, impression: { id: 7 } }; },
  };
  const verifyOwnedAdViewability = async (input) => {
    assert.equal(input.viewerId, "123e4567-e89b-42d3-a456-426614174012");
    assert.equal(input.placement, "feed");
    return { verified: true, visibleRatio: 0.8, visibleMs: 1200 };
  };
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/owned-ads/impressions`, {
      method: "POST",
      headers: { authorization: "Bearer verified-token", "content-type": "application/json" },
      body: JSON.stringify({
        campaignId: "123e4567-e89b-42d3-a456-426614174011",
        placement: "feed",
        proofToken: "p".repeat(48),
        visibleRatio: 1,
        visibleMs: 60000,
        viewerId: "attacker-controlled",
      }),
    });
    assert.equal(response.status, 201);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].viewerId, "123e4567-e89b-42d3-a456-426614174012");
    assert.equal(calls[0].visibleRatio, 0.8);
    assert.equal(calls[0].visibleMs, 1200);
  }, { verifyAccessToken, ownedAdNetwork, verifyOwnedAdViewability });
});

test("owned ad impression endpoint rejects an unverified proof without writing", async () => {
  let writes = 0;
  const verifyAccessToken = async () => ({ sub: "123e4567-e89b-42d3-a456-426614174012", tenant_id: "tenant-1", roles: ["member"] });
  const ownedAdNetwork = { recordImpression: async () => { writes += 1; return { recorded: true }; } };
  const verifyOwnedAdViewability = async () => ({ verified: false, visibleRatio: 1, visibleMs: 5000 });
  await withServer(async (baseUrl) => {
    const response = await fetch(`${baseUrl}/v1/owned-ads/impressions`, {
      method: "POST",
      headers: { authorization: "Bearer verified-token", "content-type": "application/json" },
      body: JSON.stringify({
        campaignId: "123e4567-e89b-42d3-a456-426614174011",
        placement: "feed",
        proofToken: "p".repeat(48),
      }),
    });
    assert.equal(response.status, 422);
    assert.equal((await response.json()).error, "trusted_viewability_proof_required");
    assert.equal(writes, 0);
  }, { verifyAccessToken, ownedAdNetwork, verifyOwnedAdViewability });
});


test("owned ad selection requires authentication and an authorized placement", async () => {
  const verifyAccessToken = async () => ({ sub: "123e4567-e89b-42d3-a456-426614174012", tenant_id: "tenant-1", roles: ["member"] });
  const selected = [];
  const ownedAdNetwork = { selectCampaign: async (input) => { selected.push(input); return null; } };
  await withServer(async (baseUrl) => {
    const denied = await fetch(`${baseUrl}/v1/owned-ads/selection?placement=feed`);
    assert.equal(denied.status, 401);
    const invalid = await fetch(`${baseUrl}/v1/owned-ads/selection?placement=unknown`, { headers: { authorization: "Bearer verified-token" } });
    assert.equal(invalid.status, 400);
    assert.equal(selected.length, 0);
    const response = await fetch(`${baseUrl}/v1/owned-ads/selection?placement=stories`, { headers: { authorization: "Bearer verified-token" } });
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.equal(body.ad, null);
    assert.equal(body.billable, false);
    assert.deepEqual(selected, [{ viewerId: "123e4567-e89b-42d3-a456-426614174012", placement: "stories" }]);
  }, { verifyAccessToken, ownedAdNetwork });
});
