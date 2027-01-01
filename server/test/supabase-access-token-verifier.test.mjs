import test from "node:test";
import assert from "node:assert/strict";
import { createSupabaseAccessTokenVerifier } from "../core/supabase-access-token-verifier.mjs";

const ownerId = "3ec455f7-810c-42db-a51c-534393ba2856";
const memberId = "123e4567-e89b-42d3-a456-426614174000";
const config = {
  supabaseUrl: "https://example.supabase.co",
  anonKey: "public-anon-key",
  tenantId: "nexora-production",
  ownerUserId: ownerId,
};
const token = "eyJhbGciOiJIUzI1NiJ9.synthetic-access-token";

function response(user, ok = true) {
  return { ok, async json() { return user; } };
}

test("verifies a Supabase member through the Auth user endpoint", async () => {
  let request;
  const verify = createSupabaseAccessTokenVerifier({
    ...config,
    fetchImpl: async (url, options) => {
      request = { url: String(url), options };
      return response({ id: memberId, aud: "authenticated", user_metadata: { roles: ["owner"] } });
    },
  });
  const claims = await verify(token);
  assert.equal(request.url, "https://example.supabase.co/auth/v1/user");
  assert.equal(request.options.headers.apikey, "public-anon-key");
  assert.equal(request.options.headers.authorization, "Bearer " + token);
  assert.deepEqual(claims, {
    sub: memberId, tenant_id: "nexora-production", roles: ["member"],
  });
});

test("grants owner role only to the server-configured verified owner UUID", async () => {
  const verify = createSupabaseAccessTokenVerifier({
    ...config,
    fetchImpl: async () => response({ id: ownerId, aud: "authenticated", user_metadata: { roles: [] } }),
  });
  assert.deepEqual((await verify(token)).roles, ["member", "owner"]);
});

test("rejects invalid or expired Supabase credentials", async () => {
  const verify = createSupabaseAccessTokenVerifier({
    ...config, fetchImpl: async () => response({ message: "invalid token" }, false),
  });
  await assert.rejects(verify(token), /unauthorized/);
});

test("rejects malformed Auth user responses and active bans", async () => {
  for (const user of [
    { id: "not-a-uuid", aud: "authenticated" },
    { id: memberId, aud: "anon" },
    { id: memberId, aud: "authenticated", banned_until: "2999-01-01T00:00:00.000Z" },
  ]) {
    const verify = createSupabaseAccessTokenVerifier({
      ...config, fetchImpl: async () => response(user),
    });
    await assert.rejects(verify(token), /unauthorized/);
  }
});

test("does not send malformed tokens to the identity provider", async () => {
  let called = false;
  const verify = createSupabaseAccessTokenVerifier({
    ...config, fetchImpl: async () => { called = true; return response({}); },
  });
  await assert.rejects(verify("bad token"), /unauthorized/);
  assert.equal(called, false);
});

test("fails closed on identity provider network errors", async () => {
  const verify = createSupabaseAccessTokenVerifier({
    ...config, fetchImpl: async () => { throw new Error("network details must not leak"); },
  });
  await assert.rejects(verify(token), /identity_provider_unavailable/);
});

test("rejects unsafe or incomplete server configuration", () => {
  for (const override of [
    { supabaseUrl: "http://example.supabase.co" },
    { supabaseUrl: "https://user:pass@example.supabase.co" },
    { ownerUserId: "not-a-uuid" },
    { tenantId: "" },
    { timeoutMs: 999999 },
  ]) {
    assert.throws(() => createSupabaseAccessTokenVerifier({
      ...config, fetchImpl: async () => response({}), ...override,
    }));
  }
});
