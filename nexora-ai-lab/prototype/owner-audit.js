'use strict';

// Evidence-driven, non-destructive owner audit prototype.
// This module evaluates supplied observations; it does not probe production itself.

const STATUSES = new Set(['passed', 'failed', 'needs_review', 'not_tested', 'blocked', 'not_applicable']);
const SEVERITIES = new Set(['critical', 'high', 'medium', 'low', 'info']);

function redactSensitive(value) {
  if (Array.isArray(value)) return value.map(redactSensitive);
  if (!value || typeof value !== 'object') {
    if (typeof value !== 'string') return value;
    return value
      .replace(/(password|passwd|token|authorization|otp|secret|api[_-]?key)\s*[:=]\s*[^\s,;]+/gi, '$1=[REDACTED]')
      .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[EMAIL REDACTED]')
      .replace(/\b(?:\+?\d[\d ()-]{7,}\d)\b/g, '[PHONE REDACTED]');
  }
  const out = {};
  for (const [key, child] of Object.entries(value)) {
    if (/password|passwd|token|authorization|otp|secret|api[_-]?key/i.test(key)) out[key] = '[REDACTED]';
    else out[key] = redactSensitive(child);
  }
  return out;
}

function normalizeCheck(check) {
  if (!check || typeof check !== 'object' || !check.id || !check.module) {
    throw new TypeError('Each audit check requires stable id and module.');
  }
  return {
    id: String(check.id),
    module: String(check.module),
    title: String(check.title || check.id),
    severity: SEVERITIES.has(check.severity) ? check.severity : 'medium',
    method: String(check.method || 'manual_or_automated'),
    environment: String(check.environment || 'not_specified'),
  };
}

function evaluateCheck(checkInput, observation) {
  const check = normalizeCheck(checkInput);
  if (!observation || observation.executed !== true) {
    return { ...check, status: observation?.blocked ? 'blocked' : 'not_tested',
      evidence: null, detail: observation?.reason || 'No execution evidence supplied.' };
  }
  const status = observation.status;
  if (!STATUSES.has(status) || ['not_tested', 'blocked'].includes(status)) {
    return { ...check, status: status === 'blocked' ? 'blocked' : 'needs_review',
      evidence: redactSensitive(observation.evidence || null),
      detail: String(observation.detail || 'Execution result is incomplete.') };
  }
  const hasEvidence = observation.evidence && typeof observation.evidence === 'object' && Object.keys(observation.evidence).length > 0;
  if (['passed', 'failed'].includes(status) && !hasEvidence) {
    return { ...check, status: 'needs_review', evidence: null,
      detail: 'A confirmed pass or failure requires non-empty execution evidence.' };
  }
  if (status === 'passed' && observation.acceptanceMet !== true) {
    return { ...check, status: 'needs_review', evidence: redactSensitive(observation.evidence),
      detail: 'A Passed result requires explicit acceptanceMet=true.' };
  }
  return { ...check, status,
    evidence: redactSensitive(observation.evidence || null),
    detail: String(observation.detail || '') };
}

function buildAuditReport({ inventory, observations = {}, environment = 'unspecified', generatedAt = null } = {}) {
  if (!Array.isArray(inventory)) throw new TypeError('inventory must be an array.');
  const seen = new Set();
  const results = inventory.map(raw => {
    const check = normalizeCheck(raw);
    if (seen.has(check.id)) throw new Error('duplicate_check_id:' + check.id);
    seen.add(check.id);
    return evaluateCheck({ ...check, environment }, observations[check.id]);
  });
  const counts = { total: results.length, passed: 0, failed: 0, needs_review: 0, not_tested: 0, blocked: 0, not_applicable: 0 };
  for (const item of results) counts[item.status] += 1;
  const findings = results.filter(x => ['failed', 'needs_review', 'blocked'].includes(x.status))
    .sort((a, b) => ({critical:0,high:1,medium:2,low:3,info:4}[a.severity] - {critical:0,high:1,medium:2,low:3,info:4}[b.severity]));
  return Object.freeze({
    schemaVersion: 1,
    generatedAt: generatedAt || new Date().toISOString(),
    environment,
    mode: 'audit_only_read_only',
    productionWritesPerformed: false,
    automaticRepairsPerformed: false,
    counts,
    coveragePercent: counts.total ? Math.round(((counts.passed + counts.failed + counts.needs_review) / counts.total) * 100) : 0,
    results,
    findings,
    limitations: ['Only supplied observations are evaluated; this module does not itself browse, execute UI journeys, or query backend systems.',
      'Unexecuted checks remain Not tested. A report is not a security certification.'],
  });
}

module.exports = { STATUSES, redactSensitive, evaluateCheck, buildAuditReport };
