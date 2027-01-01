const ALLOWED_EVENTS = new Set([
  "session_exchange",
  "session_refresh",
  "session_revoke",
  "owned_ad_campaign_create",\n  "owned_ad_campaign_update",
]);

const ALLOWED_OUTCOMES = new Set(["success", "denied", "error", "payment_denied", "creative_denied"]);

function safeLabel(value, fallback) {
  return typeof value === "string" && /^[a-z0-9_-]{1,40}$/i.test(value)
    ? value
    : fallback;
}

/**
 * Emits allowlisted, metadata-only audit events.
 * Never pass tokens, credentials, request bodies, IP addresses, or user identifiers.
 */
export function createAuditLogger({ write = (line) => process.stdout.write(line) } = {}) {
  if (typeof write !== "function") throw new TypeError("Audit write must be a function");

  return Object.freeze({
    async record({ event, outcome, requestId }) {
      if (!ALLOWED_EVENTS.has(event) || !ALLOWED_OUTCOMES.has(outcome)) {
        throw new TypeError("Unsupported audit event");
      }
      const record = Object.freeze({
        timestamp: new Date().toISOString(),
        component: "nexora-core",
        event,
        outcome,
        requestId: safeLabel(requestId, "unavailable"),
      });
      try {
        await write(`${JSON.stringify(record)}\n`);
      } catch {
        // Audit sink failure must not leak internals or expose secrets in fallback logs.
        // Production must monitor sink health independently.
      }
    },
  });
}
