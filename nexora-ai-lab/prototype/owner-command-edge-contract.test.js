'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../../supabase/functions/nexora-owner-command/index.ts'), 'utf8');

test('owner command endpoint requires JWT verification and checks trusted owner RPC', () => {
  assert.match(source, /auth\.getUser\(\)/);
  assert.match(source, /rpc\("nexora_is_delivery_owner"\)/);
  assert.match(source, /isOwner !== true/);
});

test('endpoint only performs fixed read-only queries and never accepts table names from prompts', () => {
  assert.match(source, /from\("nexora_aqdili_owner_cards"\)/);
  assert.match(source, /from\("nexora_delivery_orders"\)/);
  assert.match(source, /from\("nexora_delivery_merchants"\)/);
  assert.match(source, /from\("nexora_jobs_listings"\)/);
  assert.doesNotMatch(source, /body\.table|body\.sql|\.rpc\(body\./);
  assert.match(source, /readOnly: true/);
});

test('response excludes customer phone, address and private contact fields', () => {
  assert.doesNotMatch(source, /customer_phone|recipient_phone|pickup_phone|address|telephone/i);
  assert.match(source, /dataClassification = "existing_records_may_be_test_data"/);
});

test('summary status counts disclose that they cover only returned sample', () => {
  assert.match(source, /countsScope: plan\.operation === "summary" \? "returned_sample_only"/);
});
