'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const source = fs.readFileSync(path.join(__dirname, '../../index.html'), 'utf8');

test('owner AI command center is reachable only through the owner hub folder', () => {
  assert.match(source, /\{id:"aiAssistant",icon:"🧠"/);
  assert.match(source, /if\(f\.id==="aiAssistant"\)\{renderOwnerAiAssistant\(panel\);return\}/);
  assert.match(source, /async function renderOwnerAiAssistant\(panel\)/);
  assert.match(source, /if\(!owner\(\)\)return;/);
});

test('owner AI UI invokes only the fixed owner command Edge Function', () => {
  assert.match(source, /db\.functions\.invoke\("nexora-owner-command",\{body:\{command,limit:30\}\}\)/);
  assert.doesNotMatch(source, /functions\.invoke\([^\n]*\{[^\n]*(sql|table):/i);
});

test('owner AI UI labels existing order records as potentially test data', () => {
  assert.match(source, /existing_records_may_be_test_data/);
  assert.match(source, /قد تكون تجريبية/);
});

test('owner AI UI renders returned values using textContent rather than injecting result HTML', () => {
  const start = source.indexOf('async function renderOwnerAiAssistant(panel)');
  const end = source.indexOf('function openFolder(f)', start);
  assert.ok(start >= 0 && end > start);
  const block = source.slice(start, end);
  assert.match(block, /heading\.textContent=/);
  assert.match(block, /card\.append\(id\)/);
  assert.doesNotMatch(block, /innerHTML\s*=\s*data\./);
});
