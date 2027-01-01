import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import {
  authenticateRequest,
  authorizeTenant,
  authorizeRole,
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
  ownedAdNetwork = null,
  verifyOwnedAdPayment = null,
  verifyOwnedAdCreative = null,
  verifyOwnedAdViewability = null,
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
      if (["/v1/session/exchange", "/v1/session/refresh", "/v1/session/revoke", "/v1/owned-ads/campaigns", "/v1/owned-ads/impressions", "/v1/owned-ads/selection"].includes(pathname) || pathname.startsWith("/v1/owned-ads/campaigns/")) {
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

      if (pathname === "/v1/owned-ads/selection") {
        if (method !== "GET") {
          methodNotAllowed(response, requestId, "GET");
          return;
        }
        const principal = await authenticateRequestOrSession(request, sessionManager, verifyAccessToken);
        if (!principal) {
          sendJson(response, 401, requestId, { error: "unauthorized", requestId }, { "www-authenticate": "Bearer" });
          return;
        }
        if (!ownedAdNetwork || typeof ownedAdNetwork.selectCampaign !== "function") {
          sendJson(response, 503, requestId, { error: "owned_ad_selection_unavailable", requestId });
          return;
        }
        const placement = new URL(request.url ?? "/", "http://localhost").searchParams.get("placement");
        if (!["feed", "stories", "video_feed", "stores"].includes(placement)) {
          sendJson(response, 400, requestId, { error: "invalid_owned_ad_placement", requestId });
          return;
        }
        const ad = await ownedAdNetwork.selectCampaign({ viewerId: principal.subject, placement });
        sendJson(response, 200, requestId, { ad, billable: false, requestId });
        return;
      }

      if (pathname === "/v1/owned-ads/impressions") {
        if (method !== "POST") {
          methodNotAllowed(response, requestId, "POST");
          return;
        }
        const principal = await authenticateRequestOrSession(request, sessionManager, verifyAccessToken);
        if (!principal) {
          sendJson(response, 401, requestId, { error: "unauthorized", requestId }, { "www-authenticate": "Bearer" });
          return;
        }
        if (!ownedAdNetwork || typeof ownedAdNetwork.recordImpression !== "function" ||
            typeof verifyOwnedAdViewability !== "function") {
          sendJson(response, 503, requestId, { error: "owned_ad_viewability_verification_unavailable", requestId });
          return;
        }
        const body = await readJsonBody(request);
        const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
        if (typeof body.campaignId !== "string" || !uuidPattern.test(body.campaignId) ||
            !["feed", "stories", "video_feed", "stores"].includes(body.placement) ||
            typeof body.proofToken !== "string" || body.proofToken.length < 32 || body.proofToken.length > 4096) {
          sendJson(response, 400, requestId, { error: "invalid_owned_ad_impression_request", requestId });
          return;
        }
        const proof = await verifyOwnedAdViewability({
          proofToken: body.proofToken,
          campaignId: body.campaignId,
          viewerId: principal.subject,
          placement: body.placement,
        });
        if (!proof || proof.verified !== true ||
            typeof proof.visibleRatio !== "number" || proof.visibleRatio < 0.5 || proof.visibleRatio > 1 ||
            !Number.isSafeInteger(proof.visibleMs) || proof.visibleMs < 1000) {
          sendJson(response, 422, requestId, { error: "trusted_viewability_proof_required", requestId });
          return;
        }
        const result = await ownedAdNetwork.recordImpression({
          campaignId: body.campaignId,
          viewerId: principal.subject,
          placement: body.placement,
          visibleRatio: proof.visibleRatio,
          visibleMs: proof.visibleMs,
        });
        sendJson(response, result.recorded ? 201 : 200, requestId, { impression: result, requestId });
        return;
      }

      if (pathname === "/v1/owned-ads/campaigns" && method === "POST") {
        if (method !== "POST") {
          methodNotAllowed(response, requestId, "POST");
          return;
        }
        const principal = await authenticateRequestOrSession(request, sessionManager, verifyAccessToken);
        if (!principal) {
          await auditLogger.record({ event: "owned_ad_campaign_create", outcome: "denied", requestId });
          sendJson(response, 401, requestId, { error: "unauthorized", requestId }, { "www-authenticate": "Bearer" });
          return;
        }
        if (!ownedAdNetwork || typeof verifyOwnedAdPayment !== "function" || typeof verifyOwnedAdCreative !== "function") {
          sendJson(response, 503, requestId, { error: "owned_ad_campaign_creation_unavailable", requestId });
          return;
        }
        const body = await readJsonBody(request);
        if (typeof body.paymentReference !== "string" || body.paymentReference.length < 8 || body.paymentReference.length > 200 ||
            typeof body.creativeAssetId !== "string" || body.creativeAssetId.length < 1 || body.creativeAssetId.length > 200 ||
            !Array.isArray(body.placements) || !body.placements.length ||
            !body.startsAt || !body.endsAt ||
            !Number.isSafeInteger(body.dailyFrequencyCap) || !Number.isSafeInteger(body.dailyImpressionTarget)) {
          sendJson(response, 400, requestId, { error: "invalid_owned_ad_campaign_request", requestId });
          return;
        }
        const payment = await verifyOwnedAdPayment({ paymentReference: body.paymentReference, userId: principal.subject });
        if (!payment || payment.verified !== true || payment.status !== "paid" ||
            payment.userId !== principal.subject || typeof payment.paymentReference !== "string" ||
            !Number.isSafeInteger(payment.amountMinorUnits) || payment.amountMinorUnits <= 0 ||
            typeof payment.verifiedAt !== "string" || !/^[A-Z]{3}$/.test(payment.currency ?? "")) {
          await auditLogger.record({ event: "owned_ad_campaign_create", outcome: "payment_denied", requestId });
          sendJson(response, 402, requestId, { error: "verified_payment_required", requestId });
          return;
        }
        if (payment.paymentReference !== body.paymentReference) {
          sendJson(response, 402, requestId, { error: "payment_reference_mismatch", requestId });
          return;
        }
        const creative = await verifyOwnedAdCreative({ assetId: body.creativeAssetId, userId: principal.subject });
        if (!creative || creative.approved !== true || creative.brandingApplied !== true ||
            creative.brandingEmbedded !== true || typeof creative.sha256 !== "string" ||
            !/^[a-f0-9]{64}$/i.test(creative.sha256)) {
          await auditLogger.record({ event: "owned_ad_campaign_create", outcome: "creative_denied", requestId });
          sendJson(response, 422, requestId, { error: "approved_branded_creative_required", requestId });
          return;
        }
        const campaignId = randomUUID();
        const campaign = {
          id: campaignId,
          ownerId: principal.subject,
          paymentStatus: "paid",
          paymentVerifiedAt: payment.verifiedAt,
          creative: { ...creative, assetId: body.creativeAssetId },
          placements: body.placements,
          targeting: body.targeting ?? {},
          startsAt: body.startsAt,
          endsAt: body.endsAt,
          dailyFrequencyCap: body.dailyFrequencyCap,
          dailyImpressionTarget: body.dailyImpressionTarget,
        };
        const created = await ownedAdNetwork.createCampaign({
          campaign,
          paymentReference: payment.paymentReference,
          campaignFeeMinorUnits: payment.amountMinorUnits,
          currency: payment.currency,
        });
        await auditLogger.record({ event: "owned_ad_campaign_create", outcome: "success", requestId });
        sendJson(response, 201, requestId, { campaign: created, paymentStatus: "paid", requestId });
        return;
      }


      if (pathname === "/v1/owned-ads/campaigns" && method === "GET") {
        const principal = await authenticateRequestOrSession(request, sessionManager, verifyAccessToken);
        if (!principal) {
          sendJson(response, 401, requestId, { error: "unauthorized", requestId }, { "www-authenticate": "Bearer" });
          return;
        }
        if (!ownedAdNetwork || typeof ownedAdNetwork.listCampaigns !== "function") {
          sendJson(response, 503, requestId, { error: "owned_ad_campaign_listing_unavailable", requestId });
          return;
        }
        const campaigns = await ownedAdNetwork.listCampaigns({ ownerId: principal.subject });
        sendJson(response, 200, requestId, { campaigns, requestId });
        return;
      }

      const campaignStatusMatch = /^\/v1\/owned-ads\/campaigns\/([0-9a-f-]{36})\/status$/.exec(pathname);
      if (campaignStatusMatch) {
        if (method !== "PATCH") {
          methodNotAllowed(response, requestId, "PATCH");
          return;
        }
        const principal = await authenticateRequestOrSession(request, sessionManager, verifyAccessToken);
        if (!principal) {
          await auditLogger.record({ event: "owned_ad_campaign_update", outcome: "denied", requestId });
          sendJson(response, 401, requestId, { error: "unauthorized", requestId }, { "www-authenticate": "Bearer" });
          return;
        }
        if (!ownedAdNetwork || typeof ownedAdNetwork.updateCampaignStatus !== "function") {
          sendJson(response, 503, requestId, { error: "owned_ad_campaign_management_unavailable", requestId });
          return;
        }
        const body = await readJsonBody(request);
        if (!["paused", "cancelled", "approved_for_internal_distribution"].includes(body.status)) {
          sendJson(response, 400, requestId, { error: "invalid_campaign_status", requestId });
          return;
        }
        const campaign = await ownedAdNetwork.updateCampaignStatus({
          ownerId: principal.subject, campaignId: campaignStatusMatch[1], status: body.status,
        });
        if (!campaign) {
          await auditLogger.record({ event: "owned_ad_campaign_update", outcome: "denied", requestId });
          sendJson(response, 404, requestId, { error: "campaign_not_found_or_transition_not_allowed", requestId });
          return;
        }
        await auditLogger.record({ event: "owned_ad_campaign_update", outcome: "success", requestId });
        sendJson(response, 200, requestId, { campaign, requestId });
        return;
      }

      const campaignAnalyticsMatch = /^\/v1\/owned-ads\/campaigns\/([0-9a-f-]{36})\/analytics$/.exec(pathname);
      if (campaignAnalyticsMatch) {
        if (method !== "GET") {
          methodNotAllowed(response, requestId, "GET, HEAD");
          return;
        }
        const principal = await authenticateRequestOrSession(request, sessionManager, verifyAccessToken);
        if (!principal) {
          sendJson(response, 401, requestId, { error: "unauthorized", requestId }, { "www-authenticate": "Bearer" });
          return;
        }
        if (!ownedAdNetwork || typeof ownedAdNetwork.getCampaignAnalytics !== "function") {
          sendJson(response, 503, requestId, { error: "owned_ad_campaign_analytics_unavailable", requestId });
          return;
        }
        const analytics = await ownedAdNetwork.getCampaignAnalytics({
          ownerId: principal.subject, campaignId: campaignAnalyticsMatch[1],
        });
        if (!analytics) {
          sendJson(response, 404, requestId, { error: "campaign_not_found", requestId });
          return;
        }
        sendJson(response, 200, requestId, { analytics, requestId });
        return;
      }

      if (pathname === "/v1/owned-ads/revenue") {
        if (method !== "GET") {
          methodNotAllowed(response, requestId, "GET, HEAD");
          return;
        }
        const principal = await authenticateRequestOrSession(request, sessionManager, verifyAccessToken);
        if (!principal) {
          sendJson(response, 401, requestId, { error: "unauthorized", requestId }, { "www-authenticate": "Bearer" });
          return;
        }
        if (!authorizeRole(principal, "owner")) {
          sendJson(response, 403, requestId, { error: "forbidden", requestId });
          return;
        }
        if (!ownedAdNetwork || typeof ownedAdNetwork.getRevenueSummary !== "function") {
          sendJson(response, 503, requestId, { error: "owned_ad_revenue_unavailable", requestId });
          return;
        }
        const summary = await ownedAdNetwork.getRevenueSummary({ ownerId: principal.subject });
        sendJson(response, 200, requestId, { revenue: summary, requestId });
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
  ownedAdNetwork,
  verifyOwnedAdPayment,
  verifyOwnedAdCreative,
  verifyOwnedAdViewability,
} = {}) {
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new TypeError("NEXORA_PORT must be an integer from 0 to 65535");
  }

  const server = createNexoraServer({ verifyAccessToken, sessionManager, rateLimiter, auditLogger, ownedAdNetwork, verifyOwnedAdPayment, verifyOwnedAdCreative, verifyOwnedAdViewability });
  server.listen(port, host);
  return server;
}
