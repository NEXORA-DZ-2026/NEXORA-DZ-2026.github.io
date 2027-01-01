import test from "node:test";
import assert from "node:assert/strict";
import {
  authenticateRequest,
  authorizeRole,
  authorizeTenant,
  readBearerToken,
  validateVerifiedClaims,
} from "../core/identity.mjs";

function requestWithAuthorization(authorization) {
  return { headers: { authorization } };
}

test("bearer parser accepts a well-formed authorization header", () => {
  assert.equal(readBearerToken("Bearer abc.def_123-~"), "abc.def_123-~");
});

test("bearer parser rejects missing, malformed, and ambiguous headers", () => {
  for (const value of [undefined, null, "", "Basic abc", "Bearer ", "Bearer a b", "Bearer abc, Bearer def"]) {
    assert.equal(readBearerToken(value), null);
  }
});

test("authentication fails closed when no verifier is configured", async () => {
  const result = await authenticateRequest(requestWithAuthorization("Bearer token"), null);
  assert.deepEqual(result, { ok: false, reason: "unauthorized" });
});

test("authentication fails closed when token is absent", async () => {
  let called = false;
  const result = await authenticateRequest(requestWithAuthorization(undefined), async () => {
    called = true;
    return { sub: "u1", tenant_id: "t1", roles: [] };
  });
  assert.equal(result.ok, false);
  assert.equal(called, false);
});

test("authentication fails closed when trusted verifier rejects token", async () => {
  const result = await authenticateRequest(
    requestWithAuthorization("Bearer invalid"),
    async () => { throw new Error("invalid signature"); },
  );
  assert.deepEqual(result, { ok: false, reason: "unauthorized" });
});

test("claims without required identity or tenant fields are rejected", () => {
  for (const claims of [
    null,
    {},
    { sub: "u1", roles: [] },
    { sub: "u1", tenant_id: "t1", roles: "admin" },
    { sub: "u1", tenant_id: "t1", roles: [""] },
  ]) {
    assert.equal(validateVerifiedClaims(claims), null);
  }
});

test("verified claims are normalized and immutable", () => {
  const principal = validateVerifiedClaims({
    sub: "user-1",
    tenant_id: "tenant-a",
    roles: ["member", "member"],
  });
  assert.deepEqual(principal, {
    subject: "user-1",
    tenantId: "tenant-a",
    roles: ["member"],
  });
  assert.equal(Object.isFrozen(principal), true);
  assert.equal(Object.isFrozen(principal.roles), true);
});

test("valid token is accepted only through injected trusted verifier", async () => {
  const result = await authenticateRequest(
    requestWithAuthorization("Bearer valid-token"),
    async (token) => {
      assert.equal(token, "valid-token");
      return { sub: "user-1", tenant_id: "tenant-a", roles: ["member"] };
    },
  );
  assert.equal(result.ok, true);
  assert.equal(result.principal.subject, "user-1");
});

test("tenant isolation denies another tenant even with a valid principal", () => {
  const principal = validateVerifiedClaims({
    sub: "user-1", tenant_id: "tenant-a", roles: ["member"],
  });
  assert.equal(authorizeTenant(principal, "tenant-a"), true);
  assert.equal(authorizeTenant(principal, "tenant-b"), false);
  assert.equal(authorizeTenant(principal, ""), false);
  assert.equal(authorizeTenant(null, "tenant-a"), false);
});

test("role authorization requires an explicit role", () => {
  const principal = validateVerifiedClaims({
    sub: "user-1", tenant_id: "tenant-a", roles: ["member"],
  });
  assert.equal(authorizeRole(principal, "member"), true);
  assert.equal(authorizeRole(principal, "owner"), false);
  assert.equal(authorizeRole(principal, ""), false);
});


test("Supabase trusted app_metadata claims are accepted", () => {
  const principal = validateVerifiedClaims({
    sub: "user-2",
    app_metadata: { tenant_id: "tenant-b", roles: ["member", "moderator"] },
    user_metadata: { tenant_id: "tenant-evil", roles: ["owner"] },
  });
  assert.deepEqual(principal, {
    subject: "user-2",
    tenantId: "tenant-b",
    roles: ["member", "moderator"],
  });
});

test("user_metadata alone can never grant tenant or role access", () => {
  const principal = validateVerifiedClaims({
    sub: "user-3",
    user_metadata: { tenant_id: "tenant-b", roles: ["owner"] },
  });
  assert.equal(principal, null);
});

test("malformed app_metadata is rejected without trusting user_metadata", () => {
  for (const app_metadata of [null, [], "invalid"]) {
    assert.equal(validateVerifiedClaims({
      sub: "user-4",
      app_metadata,
      user_metadata: { tenant_id: "tenant-b", roles: ["owner"] },
    }), null);
  }
});
