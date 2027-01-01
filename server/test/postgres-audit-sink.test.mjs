import test from "node:test";
import assert from "node:assert/strict";
import { createPostgresAuditSink } from "../core/postgres-audit-sink.mjs";

const valid = {
  timestamp: "2027-01-01T00:00:00.000Z",
  component: "nexora-core",
  event: "session_refresh",
  outcome: "denied",
  requestId: "req_123",
};

test("PostgreSQL audit sink inserts only allowlisted metadata with parameters", async () => {
  const calls = [];
  const sink = createPostgresAuditSink({
    async query(sql, values) { calls.push({ sql, values }); },
  });
  await sink.writeAuditLine(`${JSON.stringify(valid)}\n`);
  assert.equal(calls.length, 1);
  assert.match(calls[0].sql, /INSERT INTO nexora_core\.audit_events/);
  assert.match(calls[0].sql, /VALUES \(\$1::timestamptz, \$2, \$3, \$4, \$5\)/);
  assert.deepEqual(calls[0].values, [
    valid.timestamp, valid.component, valid.event, valid.outcome, valid.requestId,
  ]);
});

test("PostgreSQL audit sink rejects extra fields and malformed records", async () => {
  const calls = [];
  const sink = createPostgresAuditSink({ async query(...args) { calls.push(args); } });
  await assert.rejects(
    sink.writeAuditLine(`${JSON.stringify({ ...valid, token: "must-not-persist" })}\n`),
    /unsupported fields/,
  );
  await assert.rejects(sink.writeAuditLine("not-json\n"), /JSON/);
  await assert.rejects(sink.writeAuditLine(JSON.stringify(valid)), /encoding/);
  assert.equal(calls.length, 0);
});

test("PostgreSQL audit sink validates allowlisted values and request identifiers", async () => {
  const sink = createPostgresAuditSink({ async query() { assert.fail("must not write"); } });
  await assert.rejects(
    sink.writeAuditLine(`${JSON.stringify({ ...valid, event: "arbitrary_event" })}\n`),
    /unsupported fields/,
  );
  await assert.rejects(
    sink.writeAuditLine(`${JSON.stringify({ ...valid, requestId: "req/with/path" })}\n`),
    /unsupported fields/,
  );
});
