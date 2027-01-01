import test from "node:test";
import assert from "node:assert/strict";
import { createNexoraServer } from "../core/server.mjs";

async function withServer(options, run) {
  const server = createNexoraServer(options);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const address = server.address();
  try {
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

const verifier = async (token) => {
  if (token !== "test-valid-token") throw new Error("invalid test token");
  return {
    sub: "synthetic-user-1",
    tenant_id: "tenant-alpha",
    roles: ["member"],
  };
};

test("identity route rejects requests without credentials", async () => {
  await withServer({}, async (base) => {
    const response = await fetch(`${base}/v1/me`);
    assert.equal(response.status, 401);
    assert.equal(response.headers.get("www-authenticate"), "Bearer");
  });
});

test("identity route rejects invalid credentials", async () => {
  await withServer({ verifyAccessToken: verifier }, async (base) => {
    const response = await fetch(`${base}/v1/me`, {
      headers: { authorization: "Bearer invalid-token" },
    });
    assert.equal(response.status, 401);
  });
});

test("identity route returns only normalized verified principal fields", async () => {
  await withServer({ verifyAccessToken: verifier }, async (base) => {
    const response = await fetch(`${base}/v1/me`, {
      headers: { authorization: "Bearer test-valid-token" },
    });
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.deepEqual(body, {
      subject: "synthetic-user-1",
      tenantId: "tenant-alpha",
      roles: ["member"],
    });
  });
});

test("tenant route grants access only to the principal tenant", async () => {
  await withServer({ verifyAccessToken: verifier }, async (base) => {
    const headers = { authorization: "Bearer test-valid-token" };
    const allowed = await fetch(`${base}/v1/tenants/tenant-alpha`, { headers });
    const denied = await fetch(`${base}/v1/tenants/tenant-beta`, { headers });

    assert.equal(allowed.status, 200);
    assert.deepEqual(await allowed.json(), {
      tenantId: "tenant-alpha",
      access: "granted",
    });
    assert.equal(denied.status, 403);
    assert.equal((await denied.json()).error, "forbidden");
  });
});

test("tenant route fails closed when no verifier is configured", async () => {
  await withServer({}, async (base) => {
    const response = await fetch(`${base}/v1/tenants/tenant-alpha`, {
      headers: { authorization: "Bearer test-valid-token" },
    });
    assert.equal(response.status, 401);
  });
});

test("authenticated routes reject unsupported methods", async () => {
  await withServer({ verifyAccessToken: verifier }, async (base) => {
    const response = await fetch(`${base}/v1/me`, {
      method: "POST",
      headers: { authorization: "Bearer test-valid-token" },
    });
    assert.equal(response.status, 405);
    assert.equal(response.headers.get("allow"), "GET, HEAD");
  });
});


test("Supabase app_metadata claims authorize tenant routes", async () => {
  const supabaseVerifier = async () => ({
    sub: "supabase-user-1",
    app_metadata: { tenant_id: "tenant-supabase", roles: ["member"] },
    user_metadata: { tenant_id: "tenant-attacker", roles: ["owner"] },
  });
  await withServer({ verifyAccessToken: supabaseVerifier }, async (base) => {
    const headers = { authorization: "Bearer test-valid-token" };
    const allowed = await fetch(base + "/v1/tenants/tenant-supabase", { headers });
    const denied = await fetch(base + "/v1/tenants/tenant-attacker", { headers });
    assert.equal(allowed.status, 200);
    assert.equal(denied.status, 403);
  });
});
