'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { buildVideoStoryboard } = require('./video-storyboard');

test('creates a complete demo journey from launch through sign-out', () => {
  const plan = buildVideoStoryboard({ inventory: [{ id: 'delivery', title: 'التوصيل', route: '/delivery', status: 'passed', coverAssetRef: 'covers/delivery.webp' }] });
  assert.equal(plan.status, 'storyboard_only_not_rendered');
  assert.equal(plan.scenes[1].id, 'app-launch');\n  assert.equal(plan.scenes[1].factualStatus, 'planned_not_captured');
  assert.equal(plan.scenes.at(-2).id, 'safe-sign-out');
  assert.ok(plan.scenes.some(s => s.featureId === 'delivery'));\n  assert.ok(plan.scenes.filter(s => s.kind !== 'feature').every(s => s.factualStatus !== 'verified' || s.id === 'brand-open' || s.id === 'brand-close'));
});
test('does not claim unverified features are working', () => {
  const plan = buildVideoStoryboard({ inventory: [{ id: 'future', title: 'ميزة مستقبلية', route: '/future', status: 'planned' }] });
  assert.ok(!plan.scenes.some(s => s.featureId === 'future'));
  const planned = buildVideoStoryboard({ inventory: [{ id: 'future', title: 'ميزة مستقبلية', route: '/future', status: 'planned' }], includeUnverifiedAsPlanned: true });
  assert.equal(planned.scenes.find(s => s.featureId === 'future').factualStatus, 'planned_not_verified');
});
test('marks credentials and OTP as forbidden capture material', () => {
  const plan = buildVideoStoryboard({ inventory: [] });
  assert.match(plan.scenes.find(s => s.id === 'demo-sign-in').privacy, /never_recorded/);
  assert.ok(plan.privacyRules.some(x => x.includes('OTPs')));
});
test('rejects duplicate feature IDs and emits portable aspect ratios', () => {
  const feature = { id: 'same', title: 'A', route: '/a', status: 'passed' };
  assert.throws(() => buildVideoStoryboard({ inventory: [feature, feature] }), /duplicate_feature_id/);
  const plan = buildVideoStoryboard({ inventory: [] });
  assert.deepEqual(plan.aspectRatios, ['16:9', '9:16']);
});
