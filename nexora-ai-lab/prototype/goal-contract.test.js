'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { createGoalContract, evaluateTransition, applyTransition } = require('./goal-contract');

const contract = createGoalContract({
  id: 'parcel-demo-001',
  version: 1,
  outcome: 'Parcel is delivered to the agreed recipient',
  constraints: [
    { type: 'must_equal', field: 'recipientCodeMatched', value: true },
    { type: 'must_not_equal', field: 'recipientPhone', value: '0000000000' },
  ],
  allowedActions: ['record_delivery', 'request_more_evidence'],
  requiredEvidence: [
    {
      id: 'delivery-proof',
      type: 'recipient_confirmation',
      scope: 'parcel-demo-001',
      source: 'courier-app',
      mustBeVerified: true,
      maxAgeMs: 300000,
    },
  ],
});

const current = { status: 'in_progress', events: [] };
const validProposal = {
  from: 'in_progress',
  to: 'completed',
  action: 'record_delivery',
  contractVersion: 1,
  facts: { recipientCodeMatched: true, recipientPhone: '0550000000' },
  evidence: [{
    id: 'ev-001',
    requirementId: 'delivery-proof',
    type: 'recipient_confirmation',
    scope: 'parcel-demo-001',
    source: 'courier-app',
    verified: true,
    observedAt: 1000,
    checkedAt: 2000,
  }],
};

test('accepts completion only with matching, verified, fresh, scoped evidence', () => {
  const result = evaluateTransition(contract, current, validProposal);
  assert.equal(result.accepted, true);
  assert.equal(result.decision, 'accept');
});

test('holds completion when evidence is missing', () => {
  const result = evaluateTransition(contract, current, { ...validProposal, evidence: [] });
  assert.equal(result.accepted, false);
  assert.ok(result.reasons.some(reason => reason.startsWith('missing_evidence')));
});

test('holds completion when evidence belongs to another parcel', () => {
  const evidence = { ...validProposal.evidence[0], scope: 'some-other-parcel' };
  const result = evaluateTransition(contract, current, { ...validProposal, evidence: [evidence] });
  assert.equal(result.accepted, false);
  assert.ok(result.reasons.some(reason => reason.startsWith('evidence_scope_mismatch')));
});

test('holds stale evidence', () => {
  const evidence = { ...validProposal.evidence[0], checkedAt: 400000 };
  const result = evaluateTransition(contract, current, { ...validProposal, evidence: [evidence] });
  assert.equal(result.accepted, false);
  assert.ok(result.reasons.some(reason => reason.startsWith('evidence_stale')));
});

test('holds a proposal that violates a user constraint', () => {
  const result = evaluateTransition(contract, current, {
    ...validProposal,
    facts: { ...validProposal.facts, recipientCodeMatched: false },
  });
  assert.equal(result.accepted, false);
  assert.ok(result.reasons.includes('constraint_failed:recipientCodeMatched'));
});

test('holds actions outside the contract', () => {
  const result = evaluateTransition(contract, current, { ...validProposal, action: 'send_money' });
  assert.equal(result.accepted, false);
  assert.ok(result.reasons.includes('action_not_allowed'));
});

test('does not mutate state when a transition is held and records why', () => {
  const result = applyTransition(contract, current, { ...validProposal, evidence: [] });
  assert.equal(result.state.status, 'in_progress');
  assert.equal(result.state.events.length, 1);
  assert.equal(result.state.events[0].decision, 'hold');
});

test('rejects stale contract versions and stale source states', () => {
  const result = evaluateTransition(contract, current, {
    ...validProposal,
    from: 'planned',
    contractVersion: 9,
  });
  assert.ok(result.reasons.includes('stale_source_state'));
  assert.ok(result.reasons.includes('contract_version_mismatch'));
});
