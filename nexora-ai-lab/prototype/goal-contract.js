'use strict';

// Outcome Integrity Kernel (OIK) — experimental deterministic gate.
// The language model (if added later) may propose transitions, but cannot
// authorize them. Only this kernel can accept a transition.

const ALLOWED_STATUSES = new Set([
  'created',
  'planned',
  'in_progress',
  'awaiting_evidence',
  'completed',
  'blocked',
  'cancelled',
]);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createGoalContract(input) {
  if (!input || typeof input !== 'object') throw new TypeError('A goal contract is required.');
  if (!input.id || !input.outcome) throw new TypeError('Contract id and outcome are required.');
  if (!Array.isArray(input.constraints)) throw new TypeError('constraints must be an array.');
  if (!Array.isArray(input.allowedActions)) throw new TypeError('allowedActions must be an array.');
  if (!Array.isArray(input.requiredEvidence)) throw new TypeError('requiredEvidence must be an array.');

  return Object.freeze({
    id: String(input.id),
    version: Number.isInteger(input.version) && input.version > 0 ? input.version : 1,
    outcome: String(input.outcome),
    constraints: clone(input.constraints),
    allowedActions: [...new Set(input.allowedActions.map(String))],
    requiredEvidence: clone(input.requiredEvidence),
  });
}

function validateEvidence(requirement, evidence) {
  if (!evidence || typeof evidence !== 'object') return 'missing_evidence';
  if (evidence.type !== requirement.type) return 'evidence_type_mismatch';
  if (requirement.scope && evidence.scope !== requirement.scope) return 'evidence_scope_mismatch';
  if (requirement.source && evidence.source !== requirement.source) return 'evidence_source_mismatch';
  if (requirement.mustBeVerified && evidence.verified !== true) return 'evidence_not_verified';
  if (requirement.maxAgeMs != null) {
    if (!Number.isFinite(evidence.observedAt) || !Number.isFinite(evidence.checkedAt)) return 'evidence_timestamp_missing';
    if (evidence.checkedAt < evidence.observedAt) return 'evidence_time_invalid';
    if (evidence.checkedAt - evidence.observedAt > requirement.maxAgeMs) return 'evidence_stale';
  }
  return null;
}

function evaluateTransition(contract, current, proposal) {
  const reasons = [];
  if (!contract || !current || !proposal) throw new TypeError('contract, current state, and proposal are required.');
  if (!ALLOWED_STATUSES.has(proposal.to)) reasons.push('unknown_target_status');
  if (proposal.from !== current.status) reasons.push('stale_source_state');
  if (proposal.contractVersion !== contract.version) reasons.push('contract_version_mismatch');
  if (!contract.allowedActions.includes(proposal.action)) reasons.push('action_not_allowed');

  for (const constraint of contract.constraints) {
    if (constraint.type === 'must_equal') {
      if (proposal.facts?.[constraint.field] !== constraint.value) reasons.push(`constraint_failed:${constraint.field}`);
    } else if (constraint.type === 'must_not_equal') {
      if (proposal.facts?.[constraint.field] === constraint.value) reasons.push(`constraint_failed:${constraint.field}`);
    } else if (constraint.type === 'must_be_true') {
      if (proposal.facts?.[constraint.field] !== true) reasons.push(`constraint_failed:${constraint.field}`);
    } else {
      reasons.push(`unsupported_constraint:${constraint.type}`);
    }
  }

  if (proposal.to === 'completed') {
    for (const requirement of contract.requiredEvidence) {
      const evidence = (proposal.evidence || []).find(item => item.requirementId === requirement.id);
      const failure = validateEvidence(requirement, evidence);
      if (failure) reasons.push(`${failure}:${requirement.id}`);
    }
  }

  return Object.freeze({
    accepted: reasons.length === 0,
    reasons,
    decision: reasons.length === 0 ? 'accept' : 'hold',
    contractId: contract.id,
    contractVersion: contract.version,
    from: current.status,
    to: proposal.to,
    action: proposal.action,
  });
}

function applyTransition(contract, current, proposal) {
  const decision = evaluateTransition(contract, current, proposal);
  const event = {
    sequence: (current.events?.length || 0) + 1,
    contractId: contract.id,
    contractVersion: contract.version,
    decision: decision.decision,
    from: current.status,
    proposedTo: proposal.to,
    action: proposal.action,
    reasons: [...decision.reasons],
    evidenceRefs: (proposal.evidence || []).map(item => ({
      requirementId: item.requirementId,
      evidenceId: item.id || null,
      type: item.type || null,
      scope: item.scope || null,
      source: item.source || null,
    })),
  };

  const next = {
    ...clone(current),
    status: decision.accepted ? proposal.to : current.status,
    events: [...(current.events || []).map(clone), event],
  };
  return { decision, state: next };
}

module.exports = {
  ALLOWED_STATUSES,
  createGoalContract,
  evaluateTransition,
  applyTransition,
};
