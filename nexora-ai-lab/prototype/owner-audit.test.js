'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { evaluateCheck, buildAuditReport, redactSensitive } = require('./owner-audit');

const check = { id: 'auth.login', module: 'authentication', title: 'Demo login', severity: 'high' };

test('does not mark an unexecuted check as passed', () => {
  assert.equal(evaluateCheck(check, null).status, 'not_tested');
});
test('Passed requires evidence and acceptance confirmation', () => {
  assert.equal(evaluateCheck(check, { executed: true, status: 'passed' }).status, 'needs_review');
  assert.equal(evaluateCheck(check, { executed: true, status: 'passed', evidence: { test: 'run-1' }, acceptanceMet: true }).status, 'passed');
});
test('does not call an unevidenced failure confirmed', () => {\n  assert.equal(evaluateCheck(check, { executed: true, status: 'failed', detail: 'Maybe failed' }).status, 'needs_review');\n});\ntest('reports failed observations and keeps audit read-only', () => {
  const report = buildAuditReport({ inventory: [check], observations: { 'auth.login': { executed: true, status: 'failed', evidence: { screenshotRef: 'synthetic://login-error' }, detail: 'Login rejected' } } });
  assert.equal(report.counts.failed, 1);
  assert.equal(report.productionWritesPerformed, false);
  assert.equal(report.automaticRepairsPerformed, false);
});
test('blocks remain distinct from not tested', () => {
  const report = buildAuditReport({ inventory: [check], observations: { 'auth.login': { blocked: true, reason: 'No demo account' } } });
  assert.equal(report.counts.blocked, 1);
});
test('rejects duplicate check IDs', () => {
  assert.throws(() => buildAuditReport({ inventory: [check, check] }), /duplicate_check_id/);
});
test('redacts secrets, emails, and phone-like values from evidence', () => {
  const safe = redactSensitive({ note: 'token=abc123 contact test@example.com +213 555 123 456', password: 'dont-show' });
  assert.match(safe.note, /REDACTED/);
  assert.equal(safe.password, '[REDACTED]');
  assert.doesNotMatch(JSON.stringify(safe), /abc123|test@example.com|dont-show/);
});
