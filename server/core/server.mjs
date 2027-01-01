import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import {
  authenticateRequest,
  authorizeTenant,
} from "./identity.mjs";

const JSON_HEADERS = Object.freeze({
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "content-security-policy": "default-src 'none'; frame-ancestors 'none'",
});

function sendJson(response, statusCode, requestId, payload, extraHeaders = {}) {
  response.writeHead(statusCode, {
    ...JSON_HEADERS,
    "x-request-id": requestId,
    ...extraHeaders,
  });
  response.end(JSON.stringify(payload));
}

function methodNotAllowed(response, requestId) {
  sendJson(response, 405, requestId, {
    error: "method_not_allowed",
    requestId,
  }, { allow: "GET, HEAD" });
}

export function createNexoraServer({ verifyAccessToken = null } = {}) {
  return createServer(async (request, response) => {
    const requestId = randomUUID();
    const method = request.method ?? "GET";
    const pathname = new URL(request.url ?? "/", "http://localhost").pathname;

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

    if (pathname === "/v1/me") {
      if (method !== "GET" && method !== "HEAD") {
        methodNotAllowed(response, requestId);
        return;
      }

      const auth = await authenticateRequest(request, verifyAccessToken);
      if (!auth.ok) {
        sendJson(response, 401, requestId, {
          error: "unauthorized",
          requestId,
        }, { "www-authenticate": "Bearer" });
        return;
      }

      sendJson(response, 200, requestId, {
        subject: auth.principal.subject,
        tenantId: auth.principal.tenantId,
        roles: auth.principal.roles,
      });
      return;
    }

    const tenantMatch = /^\/v1\/tenants\/([A-Za-z0-9_-]{1,128})$/.exec(pathname);
    if (tenantMatch) {
      if (method !== "GET" && method !== "HEAD") {
        methodNotAllowed(response, requestId);
        return;
      }

      const auth = await authenticateRequest(request, verifyAccessToken);
      if (!auth.ok) {
        sendJson(response, 401, requestId, {
          error: "unauthorized",
          requestId,
        }, { "www-authenticate": "Bearer" });
        return;
      }

      const requestedTenantId = tenantMatch[1];
      if (!authorizeTenant(auth.principal, requestedTenantId)) {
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
  });
}

export function startNexoraServer({
  host = process.env.NEXORA_HOST || "127.0.0.1",
  port = Number(process.env.NEXORA_PORT || 8080),
} = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new TypeError("NEXORA_PORT must be an integer from 0 to 65535");
  }

  const server = createNexoraServer();
  server.listen(port, host);
  return server;
}
