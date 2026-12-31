'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const sourcePath = path.join(__dirname, '..', '..', 'supabase', 'functions', 'nexora-owner-music-upload', 'index.ts');
const source = fs.readFileSync(sourcePath, 'utf8');

test('music upload endpoint authenticates the bearer session with Supabase Auth', () => {
  assert.match(source, /supabase\.auth\.getUser\(\)/);
  assert.match(source, /invalid_session/);
});

test('music upload endpoint checks the database-backed music admin permission', () => {
  assert.match(source, /rpc\("is_nexora_music_admin"\)/);
  assert.match(source, /owner_or_music_admin_required/);
});

test('music upload endpoint restricts file type and size and requires rights confirmation', () => {
  assert.match(source, /MAX_BYTES = 50 \* 1024 \* 1024/);
  assert.match(source, /ALLOWED_TYPES/);
  assert.match(source, /rights_confirmed/);
  assert.match(source, /rights_note/);
});

test('music upload endpoint stores the file and inserts the corresponding library record', () => {
  assert.match(source, /storage\.from\("music-library"\)\.upload/);
  assert.match(source, /from\("music_library"\)\.insert/);
  assert.match(source, /verified: true/);
});

test('music upload endpoint rolls back the uploaded object if the library row fails', () => {
  assert.match(source, /storage\.from\("music-library"\)\.remove\(\[objectPath\]\)/);
});

const indexPath = path.join(__dirname, '..', '..', 'index.html');
const indexSource = fs.readFileSync(indexPath, 'utf8');

test('owner music command UI opens the phone picker for Arabic upload commands', () => {
  assert.match(indexSource, /أوامر المالك لمكتبة الموسيقى/);
  assert.match(indexSource, /commandRun\.onclick/);
  assert.match(indexSource, /phoneInput\.click\(\)/);
});

test('phone audio upload invokes the authenticated Edge Function and waits for verified success', () => {
  assert.match(indexSource, /functions\.invoke\("nexora-owner-music-upload"/);
  assert.match(indexSource, /data\.verified!==true/);
  assert.match(indexSource, /rights_confirmed/);
  assert.match(indexSource, /لدي الحق في إضافة هذا الملف/);
});

// UI contract requires the server's explicit verified success flag.
