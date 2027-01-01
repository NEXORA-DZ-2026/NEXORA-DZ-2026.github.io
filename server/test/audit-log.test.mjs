import test from "node:test";
import assert from "node:assert/strict";
import { createAuditLogger } from "../core/audit-log.mjs";

test("audit logger emits only allowlisted metadata", async () => {
  const lines = [];
  const logger = createAuditLogger({ write: (line) => lines.push(line) });
  await logger.record({
    event: "session_refresh",
    outcome: "success",
    requestId: "req-123",
    accessToken: "must-not-be-logged",
    subject: "private-user",
    ip: "192.0.2.1",
  });

  const record = JSON.parse(lines[0]);
  assert.equal(record.component, "nexora-core");
  assert.equal(record.event, "session_refresh");
  assert.equal(record.outcome, "success");
  assert.equal(record.requestId, "req-123");
  assert.equal("accessToken" in record, false);
  assert.equal("subject" in record, false);
  assert.equal("ip" in record, false);
  assert.equal(lines[0].includes("must-not-be-logged"), false);
});

test("audit logger rejects unknown event names and bounds request ids", async () => {
  const lines = [];
  const logger = createAuditLogger({ write: (line) => lines.push(line) });
  await assert.rejects(
    logger.record({ event: "unknown", outcome: "success", requestId: "req" }),
    TypeError,
  );
  await logger.record({
    event: "session_exchange",
    outcome: "denied",
    requestId: "sensitive id with spaces",
  });
  assert.equal(JSON.parse(lines[0]).requestId, "unavailable");
});

test("audit sink failures do not expose details or break caller", async () => {
  const logger = createAuditLogger({
    write: () => { throw new Error("secret sink details"); },
  });
  await assert.doesNotReject(logger.record({
    event: "session_revoke",
    outcome: "success",
    requestId: "req-9",
  }));
});
