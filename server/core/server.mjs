import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import {
  authenticateRequest,
  authorizeTenant,
} from "./identity.mjs";
import { createSessionManager } from "./sessions.mjs";
import { createRateLimiter } from "./rate-limit.mjs";
import { createAuditLogger } from "./audit-log.mjs";

const JSON_HEADERS = Object.freeze({
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
});
const MAX_JSON_BODY_BYTES = 4096;

function sendJson(response, statusCode, requestId, payload, extraHeaders = {}) {
  response.writeHead(statusCode, {
    ...JSON_HEADERS,
    "x-request-id": requestId,
    ...extraHeaders,
  });
  response.end(JSON.stringify(payload));
}

function methodNotAllowed(response, requestId, allow = "GET, HEAD") {
  sendJson(response, 405, requestId, {
    error: "method_not_allowed",
    requestId,
  }, { allow });
}

async function readJsonBody(request) {
  const contentType = request.headers["content-type"] ?? "";
  if (!/^application\/json(?:\s*;|\s*$)/i.test(contentType)) {
    const error = new Error("unsupported_media_type");
    error.statusCode = 415;
    throw error;
  }

  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_JSON_BODY_BYTES) {
      const error = new Error("payload_too_large");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  let body;
  try {
    body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("invalid_json");
    error.statusCode = 400;
    throw error;
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("invalid_json");
    error.statusCode = 400;
    throw error;
  }
  return body;
}

function principalToClaims(principal) {
  return {
    sub: principal.subject,
    tenant_id: principal.tenantId,
    roles: [...principal.roles],
  };
}

export function createNexoraServer({
  verifyAccessToken = null,
  sessionManager = createSessionManager(),
  rateLimiter = createRateLimiter(),
  auditLogger = createAuditLogger(),
} = {}) {
  if (!rateLimiter || typeof rateLimiter.check !== "function") {
    throw new TypeError("A compatible rate limiter is required");
  }
  if (!auditLogger || typeof auditLogger.record !== "function") {
    throw new TypeError("A compatible audit logger is required");
  }

  return createServer(async (request, response) => {
    const requestId = randomUUID();
    const method = request.method ?? "GET";
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;

    try {
      if (["/v1/session/exchange", "/v1/session/refresh", "/v1/session/revoke"].includes(pathname)) {
        // Use the transport peer address only; never trust caller-supplied forwarding headers.
        const peer = request.socket?.remoteAddress ?? "unknown";
        const limit = rateLimiter.check(`${pathname}:${peer}`);
        if (!limit.allowed) {
          sendJson(response, 429, requestId, {
            error: "rate_limited",
            requestId,
          }, { "retry-after": String(limit.retryAfterSeconds) });
          return;
        }
      }
      if (pathname === "/healthz") {
        if (method !== "GET" && method !== "HEAD") {
          methodNotAllowed(response, requestId);
          return;
        }

        response.writeHead(200, {
          ...JSON_HEADERS,
          "x-request-id": requestId,
        });
        response.end(method === "HEAD" ? undefined : JSON.stringify({
          service: "nexora-core",
          status: "alive",
          requestId,
        }));
        return;
      }

      if (pathname === "/readyz") {
        if (method !== "GET" && method !== "HEAD") {
          methodNotAllowed(response, requestId);
          return;
        }

        sendJson(response, 503, requestId, {
          service: "nexora-core",
          status: "not_ready",
          requestId,
        });
        return;
      }

      if (pathname === "/v1/session/exchange") {
        if (method !== "POST") {
          methodNotAllowed(response, requestId, "POST");
          return;
        }

        const auth = await authenticateRequest(request, verifyAccessToken);
        if (!auth.ok) {
          await auditLogger.record({ event: "session_exchange", outcome: "denied", requestId });
          sendJson(response, 401, requestId, {
            error: "unauthorized",
            requestId,
          }, { "www-authenticate": "Bearer" });
          return;
        }

        const session = await sessionManager.createSession(principalToClaims(auth.principal));
        await auditLogger.record({ event: "session_exchange", outcome: "success", requestId });
        sendJson(response, 201, requestId, session);
        return;
      }

      if (pathname === "/v1/session/refresh") {
        if (method !== "POST") {
          methodNotAllowed(response, requestId, "POST");
          return;
        }

        const body = await readJsonBody(request);
        if (typeof body.refreshToken !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(body.refreshToken)) {
          const error = new Error("invalid_refresh_token_format");
          error.statusCode = 400;
          throw error;
        }
        const result = await sessionManager.refreshSession(body.refreshToken);
        if (!result.ok) {
          await auditLogger.record({ event: "session_refresh", outcome: "denied", requestId });
          sendJson(response, 401, requestId, {
            error: "invalid_refresh_token",
            requestId,
          });
          return;
        }
        await auditLogger.record({ event: "session_refresh", outcome: "success", requestId });
        sendJson(response, 200, requestId, result.session);
        return;
      }

      if (pathname === "/v1/session/revoke") {
        if (method !== "POST") {
          methodNotAllowed(response, requestId, "POST");
          return;
        }

        const bearer = request.headers?.authorization;
        const token = typeof bearer === "string" && bearer.startsWith("Bearer ")
          ? bearer.slice(7)
          : null;
        const auth = await sessionManager.authenticateAccessToken(token);
        if (!auth) {
          await auditLogger.record({ event: "session_revoke", outcome: "denied", requestId });
          sendJson(response, 401, requestId, {
            error: "unauthorized",
            requestId,
          }, { "www-authenticate": "Bearer" });
          return;
        }

        await sessionManager.revokeSession(auth.sessionId);
        await auditLogger.record({ event: "session_revoke", outcome: "success", requestId });
        sendJson(response, 200, requestId, { revoked: true, requestId });
        return;
      }

      if (pathname === "/v1/me") {
        if (method !== "GET" && method !== "HEAD") {
          methodNotAllowed(response, requestId);
          return;
        }

        const auth = await authenticateRequestOrSession(request, sessionManager, verifyAccessToken);
        if (!auth) {
          sendJson(response, 401, requestId, {
            error: "unauthorized",
            requestId,
          }, { "www-authenticate": "Bearer" });
          return;
        }

        sendJson(response, 200, requestId, {
          subject: auth.subject,
          tenantId: auth.tenantId,
          roles: auth.roles,
        });
        return;
      }

      const tenantMatch = /^\/v1\/tenants\/([A-Za-z0-9_-]{1,128})$/.exec(pathname);
      if (tenantMatch) {
        if (method !== "GET" && method !== "HEAD") {
          methodNotAllowed(response, requestId);
          return;
        }

        const auth = await authenticateRequestOrSession(request, sessionManager, verifyAccessToken);
        if (!auth) {
          sendJson(response, 401, requestId, {
            error: "unauthorized",
            requestId,
          }, { "www-authenticate": "Bearer" });
          return;
        }

        const requestedTenantId = tenantMatch[1];
        if (!authorizeTenant(auth, requestedTenantId)) {
          sendJson(response, 403, requestId, {
            error: "forbidden",
            requestId,
          });
          return;
        }

        sendJson(response, 200, requestId, {
          tenantId: requestedTenantId,
          access: "granted",
        });
        return;
      }

      sendJson(response, 404, requestId, {
        error: "not_found",
        requestId,
      });
    } catch (error) {
      const statusCode = [400, 413, 415].includes(error?.statusCode)
        ? error.statusCode
        : 500;
      sendJson(response, statusCode, requestId, {
        error: statusCode === 500 ? "internal_error" : error.message,
        requestId,
      });
    }
  });
}

async function authenticateSessionOrProvider(request, sessionManager, verifyAccessToken) {
  const header = request.headers?.authorization;
  if (typeof header === "string" && header.startsWith("Bearer ")) {
    const token = header.slice(7);
    const principal = await sessionManager.authenticateAccessToken(token);
    if (principal) return principal;
  }
  const auth = await authenticateRequest(request, verifyAccessToken);
  return auth.ok ? auth.principal : null;
}

async function authenticateRequestOrSession(request, sessionManager, verifyAccessToken) {
  return authenticateSessionOrProvider(request, sessionManager, verifyAccessToken);
}

export function startNexoraServer({
  host = process.env.NEXORA_HOST || "127.0.0.1",
  port = Number(process.env.NEXORA_PORT || 8080),
  verifyAccessToken = null,
  sessionManager,
  rateLimiter,
  auditLogger,
} = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new TypeError("NEXORA_PORT must be an integer from 0 to 65535");
  }

  const server = createNexoraServer({ verifyAccessToken, sessionManager, rateLimiter, auditLogger });
  server.listen(port, host);
  return server;
}
