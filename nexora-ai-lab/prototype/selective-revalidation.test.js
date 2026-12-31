'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const {
  fingerprint,
  planSelectiveRevalidation,
  appendProofEvent,
  verifyProofChain,
} = require('./selective-revalidation');

const v1 = {
  id: 'goal-1',
  version: 1,
  outcome: 'Complete parcel delivery',
  allowedActions: ['record_delivery'],
  constraints: [
    { id: 'c1', type: 'must_equal', field: 'region', value: 'DZ' },
    { id: 'c2', type: 'must_be_true', field: 'recipientCodeMatched' },
  ],
  requiredEvidence: [
    { id: 'e1', type: 'recipient_confirmation' },
    { id: 'e2', type: 'courier_location' },
  ],
};
const v2 = {
  ...v1,
  version: 2,
  constraints: [
    { id: 'c1', type: 'must_equal', field: 'region', value: 'DZ' },
    { id: 'c2', type: 'must_be_true', field: 'recipientCodeMatched' },
    { id: 'c3', type: 'must_be_true', field: 'parcelSealIntact' },
  ],
  requiredEvidence: [
    { id: 'e1', type: 'recipient_confirmation' },
    { id: 'e2', type: 'courier_location' },
  ],
};

test('fingerprint is independent of object key order', () => {
  assert.equal(fingerprint({ a: 1, b: 2 }), fingerprint({ b: 2, a: 1 }));
});

test('fingerprint rejects undefined, non-finite values, and cycles', () => {
  assert.throws(() => fingerprint({ a: undefined }), /undefined/);
  assert.throws(() => fingerprint({ a: Number.NaN }), /finite/);
  const cyclic = {}; cyclic.self = cyclic;
  assert.throws(() => fingerprint(cyclic), /cycles/);
});

test('contract revision invalidates only artifacts with changed declared dependencies', () => {
  const plan = planSelectiveRevalidation(v1, v2, [
    { id: 'proof-recipient', dependsOn: { complete: true, evidence: ['e1'], constraints: ['c2'] } },
    { id: 'proof-seal', dependsOn: { complete: true, constraints: ['c3'] } },
    { id: 'map-tile', dependsOn: { complete: true, constraints: ['c1'] } },
  ]);
  assert.deepEqual(plan.invalidated.map(x => x.id), ['proof-seal']);
  assert.deepEqual(plan.retained.map(x => x.id), ['proof-recipient', 'map-tile']);
  assert.deepEqual(plan.changedConstraintIds, ['c3']);
});

test('missing or incomplete dependency declarations fail closed', () => {
  const plan = planSelectiveRevalidation(v1, v2, [
    { id: 'unknown-deps' },
    { id: 'incomplete-deps', dependsOn: { complete: false, constraints: ['c1'] } },
  ]);
  assert.deepEqual(plan.invalidated.map(x => x.id), ['unknown-deps', 'incomplete-deps']);
  assert.equal(plan.retained.length, 0);
});

test('unknown dependency references are invalidated conservatively', () => {
  const plan = planSelectiveRevalidation(v1, v2, [
    { id: 'orphan-ref', dependsOn: { complete: true, evidence: ['missing-id'] } },
  ]);
  assert.deepEqual(plan.invalidated.map(x => x.id), ['orphan-ref']);
});

test('removing a required evidence item invalidates dependent artifacts', () => {
  const next = { ...v1, version: 2, requiredEvidence: [{ id: 'e1', type: 'recipient_confirmation' }] };
  const plan = planSelectiveRevalidation(v1, next, [
    { id: 'loc-proof', dependsOn: { complete: true, evidence: ['e2'] } },
    { id: 'recipient-proof', dependsOn: { complete: true, evidence: ['e1'] } },
  ]);
  assert.deepEqual(plan.invalidated.map(x => x.id), ['loc-proof']);
});

test('outcome changes require full review and invalidate all supplied artifacts', () => {
  const next = { ...v1, version: 2, outcome: 'Return parcel to sender' };
  const plan = planSelectiveRevalidation(v1, next, [
    { id: 'a', dependsOn: { complete: true } },
    { id: 'b', dependsOn: { complete: true, evidence: ['e1'] } },
  ]);
  assert.equal(plan.requiresFullReview, true);
  assert.equal(plan.invalidated.length, 2);
});

test('rejects duplicate dependency identifiers', () => {
  assert.throws(() => planSelectiveRevalidation(v1, v2, [
    { id: 'x', dependsOn: { complete: true } }, { id: 'x', dependsOn: { complete: true } },
  ]), /Duplicate/);
});

test('rejects contract identity changes and non-increasing or non-integer versions', () => {
  assert.throws(() => planSelectiveRevalidation(v1, { ...v2, id: 'other' }, []), /same contract id/);
  assert.throws(() => planSelectiveRevalidation(v1, { ...v2, version: 1 }, []), /greater integer/);
  assert.throws(() => planSelectiveRevalidation(v1, { ...v2, version: 2.5 }, []), /greater integer/);
});

test('proof chain validates intact events', () => {
  const first = appendProofEvent(null, {
    sequence: 1, contractId: 'g', contractVersion: 1,
    decision: 'hold', transitionId: 't1', evidenceFingerprints: ['x'],
  });
  const second = appendProofEvent(first.eventHash, {
    sequence: 2, contractId: 'g', contractVersion: 1,
    decision: 'accept', transitionId: 't2', evidenceFingerprints: ['y'],
  });
  assert.equal(verifyProofChain([first, second]).valid, true);
});

test('proof chain detects modified, reordered, and malformed events', () => {
  const first = appendProofEvent(null, {
    sequence: 1, contractId: 'g', contractVersion: 1,
    decision: 'hold', transitionId: 't1', evidenceFingerprints: [],
  });
  const second = appendProofEvent(first.eventHash, {
    sequence: 2, contractId: 'g', contractVersion: 1,
    decision: 'accept', transitionId: 't2', evidenceFingerprints: [],
  });
  const tampered = { ...second, decision: 'hold' };
  assert.equal(verifyProofChain([first, tampered]).valid, false);
  assert.equal(verifyProofChain([second, first]).valid, false);
  assert.equal(verifyProofChain([null]).valid, false);
});

test('dependency metadata with invalid shapes is rejected', () => {
  assert.throws(() => planSelectiveRevalidation(v1, v2, [
    { id: 'bad', dependsOn: { complete: true, evidence: 'e1' } },
  ]), /invalid evidence dependencies/);
});
