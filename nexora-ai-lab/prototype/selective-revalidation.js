'use strict';

// Experimental selective revalidation planner.
// It does not execute tasks or authorize actions. It computes which cached
// evidence/work items are potentially stale after a goal-contract revision.

function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  }
  return JSON.stringify(value);
}

function fingerprint(value) {
  const crypto = require('node:crypto');
  return crypto.createHash('sha256').update(canonical(value)).digest('hex');
}

function indexById(items, label) {
  const result = new Map();
  for (const item of items || []) {
    if (!item || typeof item.id !== 'string' || !item.id) {
      throw new TypeError(`${label} entries require a non-empty id.`);
    }
    if (result.has(item.id)) throw new TypeError(`Duplicate ${label} id: ${item.id}`);
    result.set(item.id, item);
  }
  return result;
}

function changedIds(beforeItems, afterItems) {
  const before = indexById(beforeItems, 'before item');
  const after = indexById(afterItems, 'after item');
  const changed = new Set();
  for (const [id, oldValue] of before) {
    if (!after.has(id) || fingerprint(oldValue) !== fingerprint(after.get(id))) changed.add(id);
  }
  for (const id of after.keys()) if (!before.has(id)) changed.add(id);
  return changed;
}

function planSelectiveRevalidation(previousContract, nextContract, artifacts) {
  if (!previousContract || !nextContract || !artifacts) {
    throw new TypeError('Both contract versions and artifacts are required.');
  }
  if (previousContract.id !== nextContract.id) {
    throw new Error('A revision must retain the same contract id.');
  }
  if (!(nextContract.version > previousContract.version)) {
    throw new Error('The next contract version must be greater.');
  }

  indexById(artifacts, 'artifact');
  const changedConstraints = changedIds(previousContract.constraints, nextContract.constraints);
  const changedEvidence = changedIds(previousContract.requiredEvidence, nextContract.requiredEvidence);
  const changedActions = fingerprint(previousContract.allowedActions || []) !== fingerprint(nextContract.allowedActions || []);
  const outcomeChanged = previousContract.outcome !== nextContract.outcome;

  const invalidated = [];
  const retained = [];
  for (const artifact of artifacts) {
    const dependencies = artifact.dependsOn || {};
    const affected =
      outcomeChanged ||
      changedActions ||
      (dependencies.constraints || []).some(id => changedConstraints.has(id)) ||
      (dependencies.evidence || []).some(id => changedEvidence.has(id)) ||
      (dependencies.actions || []).length > 0 && changedActions;

    (affected ? invalidated : retained).push({
      id: artifact.id,
      reason: affected ? 'contract_dependency_changed' : 'no_declared_dependency_changed',
    });
  }

  return Object.freeze({
    contractId: previousContract.id,
    fromVersion: previousContract.version,
    toVersion: nextContract.version,
    changedConstraintIds: [...changedConstraints].sort(),
    changedEvidenceRequirementIds: [...changedEvidence].sort(),
    allowedActionsChanged: changedActions,
    outcomeChanged,
    invalidated,
    retained,
    requiresFullReview: outcomeChanged || changedActions,
    warning: 'Dependency declarations must be complete and trustworthy. This planner cannot prove that an omitted dependency is irrelevant.',
  });
}

function appendProofEvent(previousEventHash, event) {
  const body = {
    sequence: event.sequence,
    contractId: event.contractId,
    contractVersion: event.contractVersion,
    decision: event.decision,
    transitionId: event.transitionId,
    evidenceFingerprints: [...(event.evidenceFingerprints || [])].sort(),
    previousEventHash: previousEventHash || null,
  };
  return Object.freeze({ ...body, eventHash: fingerprint(body) });
}

function verifyProofChain(events) {
  let previous = null;
  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    const expected = appendProofEvent(previous, event);
    if (event.sequence !== i + 1 || event.previousEventHash !== (previous || null) || event.eventHash !== expected.eventHash) {
      return { valid: false, failedAt: i + 1 };
    }
    previous = event.eventHash;
  }
  return { valid: true, count: events.length, finalHash: previous };
}

module.exports = {
  fingerprint,
  planSelectiveRevalidation,
  appendProofEvent,
  verifyProofChain,
};
