'use strict';

// Experimental selective revalidation planner.
// It computes which cached evidence/work items may be stale after a
// goal-contract revision. It never executes tasks or authorizes actions.

function canonical(value, seen = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new TypeError('Fingerprint values must contain finite numbers.');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    if (seen.has(value)) throw new TypeError('Fingerprint values cannot contain cycles.');
    seen.add(value);
    const result = '[' + value.map(item => canonical(item, seen)).join(',') + ']';
    seen.delete(value);
    return result;
  }
  if (value && typeof value === 'object') {
    if (Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) {
      throw new TypeError('Fingerprint values must use plain objects.');
    }
    if (seen.has(value)) throw new TypeError('Fingerprint values cannot contain cycles.');
    seen.add(value);
    const keys = Object.keys(value).sort();
    const result = '{' + keys.map(key => {
      if (value[key] === undefined) throw new TypeError('Fingerprint values cannot contain undefined.');
      return JSON.stringify(key) + ':' + canonical(value[key], seen);
    }).join(',') + '}';
    seen.delete(value);
    return result;
  }
  throw new TypeError('Fingerprint values must be JSON-compatible.');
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
  if (!previousContract || !nextContract || !Array.isArray(artifacts)) {
    throw new TypeError('Both contract versions and an artifacts array are required.');
  }
  if (previousContract.id !== nextContract.id) {
    throw new Error('A revision must retain the same contract id.');
  }
  if (!Number.isInteger(previousContract.version) || !Number.isInteger(nextContract.version) ||
      !(nextContract.version > previousContract.version)) {
    throw new Error('The next contract version must be a greater integer.');
  }

  indexById(artifacts, 'artifact');
  const changedConstraints = changedIds(previousContract.constraints || [], nextContract.constraints || []);
  const changedEvidence = changedIds(previousContract.requiredEvidence || [], nextContract.requiredEvidence || []);
  const changedActions = fingerprint(previousContract.allowedActions || []) !== fingerprint(nextContract.allowedActions || []);
  const outcomeChanged = previousContract.outcome !== nextContract.outcome;
  const contractChanged = changedConstraints.size > 0 || changedEvidence.size > 0 || changedActions || outcomeChanged;

  const invalidated = [];
  const retained = [];
  for (const artifact of artifacts) {
    const dependencies = artifact.dependsOn;
    // Fail closed: selective retention is allowed only when the artifact
    // explicitly attests that its dependency declaration is complete.
    let affected = outcomeChanged || changedActions ||
      (contractChanged && (!dependencies || dependencies.complete !== true));

    if (dependencies && typeof dependencies === 'object') {
      for (const [kind, changed] of [['constraints', changedConstraints], ['evidence', changedEvidence]]) {
        const declared = dependencies[kind] || [];
        if (!Array.isArray(declared)) throw new TypeError(`Artifact ${artifact.id} has invalid ${kind} dependencies.`);
        if (declared.some(id => typeof id !== 'string' || !id)) {
          throw new TypeError(`Artifact ${artifact.id} has invalid ${kind} dependency identifiers.`);
        }
        if (declared.some(id => changed.has(id))) affected = true;
        // A reference absent from both contract versions is unverifiable.
        const known = new Set([
          ...((kind === 'constraints' ? previousContract.constraints : previousContract.requiredEvidence) || []).map(x => x.id),
          ...((kind === 'constraints' ? nextContract.constraints : nextContract.requiredEvidence) || []).map(x => x.id),
        ]);
        if (declared.some(id => !known.has(id))) affected = true;
      }
    } else if (dependencies != null) {
      throw new TypeError(`Artifact ${artifact.id} has invalid dependency metadata.`);
    }

    (affected ? invalidated : retained).push({
      id: artifact.id,
      reason: affected ? 'dependency_changed_or_unproven' : 'complete_dependencies_unaffected',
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
    warning: 'Selective retention requires complete, trustworthy dependency declarations. Missing or unverifiable declarations are invalidated conservatively.',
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
  if (!Array.isArray(events)) return { valid: false, failedAt: 0, reason: 'events_not_array' };
  let previous = null;
  for (let i = 0; i < events.length; i++) {
    const event = events[i];
    if (!event || !Array.isArray(event.evidenceFingerprints)) {
      return { valid: false, failedAt: i + 1, reason: 'invalid_event_shape' };
    }
    let expected;
    try {
      expected = appendProofEvent(previous, event);
    } catch {
      return { valid: false, failedAt: i + 1, reason: 'invalid_event_content' };
    }
    if (event.sequence !== i + 1 || event.previousEventHash !== (previous || null) || event.eventHash !== expected.eventHash) {
      return { valid: false, failedAt: i + 1, reason: 'chain_mismatch' };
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
