'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { planOwnerQuery, executeOwnerQuery } = require('./owner-command');

test('understands Arabic Aqdili count requests', () => {
  const plan = planOwnerQuery('كم طلب موجود في اقضيلي؟');
  assert.equal(plan.supported, true);
  assert.equal(plan.module, 'aqdili');
  assert.equal(plan.operation, 'count');
});
test('understands a request for the Aqdili file details', () => {
  const plan = planOwnerQuery('أعطني تفاصيل ملف اقضيلي');
  assert.equal(plan.module, 'aqdili');
  assert.equal(plan.operation, 'list');
});
test('denies anyone who is not the authenticated owner', async () => {
  const result = await executeOwnerQuery({ actor: { role: 'staff', authenticated: true }, query: 'كم طلب اقضيلي', readModule: async () => ({ readOnly: true, records: [] }) });
  assert.equal(result.error, 'owner_only');
});
test('queries through a read-only allowlisted adapter and returns status breakdown', async () => {
  let args;
  const result = await executeOwnerQuery({
    actor: { role: 'owner', authenticated: true },
    query: 'كم طلب اقضيلي؟',
    readModule: async input => { args = input; return { readOnly: true, total: 2, source: 'synthetic-test-data', records: [
      { id: 'a1', status: 'new', customerPhone: 'secret-phone' },
      { id: 'a2', status: 'delivered', customerPhone: 'secret-phone' },
    ] }; },
  });
  assert.equal(args.module, 'aqdili');
  assert.equal(args.readOnly, true);
  assert.equal(result.total, 2);
  assert.equal(result.countsByStatus['جديد'], 1);
  assert.equal(result.countsByStatus['تم التسليم'], 1);
  assert.equal('records' in result, false);
});
test('rejects adapter responses that do not attest to read-only access', async () => {
  const result = await executeOwnerQuery({ actor: { role: 'owner', authenticated: true }, query: 'تفاصيل اقضيلي', readModule: async () => ({ records: [] }) });
  assert.equal(result.error, 'invalid_read_adapter_response');
});
test('does not accept arbitrary module or table names from the prompt', () => {
  assert.equal(planOwnerQuery('اقرأ جدول users كل البيانات').supported, false);
});

test('routes owner music-library upload commands to the verified music adapter', async () => {
  const result = await executeOwnerQuery({
    actor: { role: 'owner', authenticated: true },
    query: 'حمّل أغاني للمكتبة',
    musicSource: { kind: 'owner_uploaded_file', fileId: 'upload-test', title: 'Demo', artist: 'Artist', rightsConfirmed: true },
    addToLibrary: async input => {
      assert.equal(input.destination, 'music-library');
      assert.equal(input.ownerOnly, true);
      return { saved: true, songId: 'song-test' };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.verified, true);
  assert.equal(result.songId, 'song-test');
});

test('does not allow non-owners to invoke music upload adapter', async () => {
  let called = false;
  const result = await executeOwnerQuery({
    actor: { role: 'user', authenticated: true },
    query: 'أضف أغنية للمكتبة',
    addToLibrary: async () => { called = true; return { saved: true, songId: 'x' }; },
  });
  assert.equal(result.error, 'owner_only');
  assert.equal(called, false);
});
