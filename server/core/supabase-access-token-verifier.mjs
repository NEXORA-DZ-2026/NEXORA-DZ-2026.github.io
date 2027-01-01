const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function required(value, name) {
  if (typeof value !== "string" || !value.trim()) {
    throw new TypeError(name + " is required");
  }
  return value.trim();
}

/**
 * Verify Supabase access tokens through the trusted Supabase Auth user endpoint.
 * The project URL, anon key, tenant and owner identity are server configuration;
 * none are accepted from the HTTP request or token user_metadata.
 */
export function createSupabaseAccessTokenVerifier({
  supabaseUrl,
  anonKey,
  tenantId,
  ownerUserId,
  fetchImpl = globalThis.fetch,
  timeoutMs = 5000,
}) {
  const base = new URL(required(supabaseUrl, "Supabase URL"));
  if (base.protocol !== "https:" || base.username || base.password ||
      base.search || base.hash) {
    throw new TypeError("Supabase URL must be a clean HTTPS origin");
  }
  const key = required(anonKey, "Supabase anon key");
  const tenant = required(tenantId, "NEXORA tenant ID");
  const owner = required(ownerUserId, "NEXORA owner user ID");
  if (!UUID.test(owner)) throw new TypeError("NEXORA owner user ID must be a UUID");
  if (typeof fetchImpl !== "function") throw new TypeError("A fetch implementation is required");
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 100 || timeoutMs > 30000) {
    throw new TypeError("Invalid Supabase Auth timeout");
  }

  const userEndpoint = new URL("/auth/v1/user", base);

  return async function verifySupabaseAccessToken(accessToken) {
    if (typeof accessToken !== "string" || accessToken.length < 20 ||
        accessToken.length > 8192 || /\s/.test(accessToken)) {
      throw new Error("unauthorized");
    }

    let response;
    try {
      response = await fetchImpl(userEndpoint, {
        method: "GET",
        headers: {
          apikey: key,
          authorization: "Bearer " + accessToken,
          accept: "application/json",
        },
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      throw new Error("identity_provider_unavailable");
    }

    if (!response?.ok) throw new Error("unauthorized");

    let user;
    try {
      user = await response.json();
    } catch {
      throw new Error("unauthorized");
    }

    if (!user || typeof user !== "object" || Array.isArray(user) ||
        typeof user.id !== "string" || !UUID.test(user.id) ||
        user.aud !== "authenticated") {
      throw new Error("unauthorized");
    }

    if (user.banned_until) {
      const bannedUntil = Date.parse(user.banned_until);
      if (Number.isFinite(bannedUntil) && bannedUntil > Date.now()) {
        throw new Error("unauthorized");
      }
    }

    // Only a server-configured, Auth-verified UUID receives the owner role.
    // Never grant roles from user_metadata or caller-provided request fields.
    const roles = user.id.toLowerCase() === owner.toLowerCase()
      ? ["member", "owner"]
      : ["member"];

    return Object.freeze({
      sub: user.id,
      tenant_id: tenant,
      roles: Object.freeze(roles),
    });
  };
}
