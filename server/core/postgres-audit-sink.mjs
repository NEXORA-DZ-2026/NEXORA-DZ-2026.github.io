const EVENTS = new Set(["session_exchange", "session_refresh", "session_revoke"]);
const OUTCOMES = new Set(["success", "denied", "error"]);
const KEYS = ["timestamp", "component", "event", "outcome", "requestId"];

function validateRecord(record) {
  if (!record || typeof record !== "object" || Array.isArray(record)) return false;
  if (Object.keys(record).length !== KEYS.length || KEYS.some((key) => !Object.hasOwn(record, key))) return false;
  if (record.component !== "nexora-core" || !EVENTS.has(record.event) || !OUTCOMES.has(record.outcome)) return false;
  if (typeof record.timestamp !== "string" || !Number.isFinite(Date.parse(record.timestamp))) return false;
  return typeof record.requestId === "string" && /^[a-z0-9_-]{1,40}$/i.test(record.requestId);
}

/**
 * Adapts the metadata-only audit logger's line writer to PostgreSQL.
 * The adapter rejects extra fields so credentials and personal data cannot be persisted.
 */
export function createPostgresAuditSink(pool) {
  if (!pool || typeof pool.query !== "function") {
    throw new TypeError("A PostgreSQL-compatible pool is required");
  }
  return async function writeAuditLine(line) {
    if (typeof line !== "string" || line.length > 2048 || !line.endsWith("\n")) {
      throw new TypeError("Invalid audit record encoding");
    }
    let record;
    try {
      record = JSON.parse(line.slice(0, -1));
    } catch {
      throw new TypeError("Invalid audit record JSON");
    }
    if (!validateRecord(record)) throw new TypeError("Audit record contains unsupported fields or values");
    await pool.query(
      `INSERT INTO nexora_core.audit_events
        (recorded_at, component, event, outcome, request_id)
       VALUES ($1::timestamptz, $2, $3, $4, $5)`,
      [record.timestamp, record.component, record.event, record.outcome, record.requestId],
    );
  };
}
