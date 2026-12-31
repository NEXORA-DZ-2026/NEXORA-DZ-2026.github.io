'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { planMusicLibraryCommand, validateMusicSource, executeMusicLibraryCommand } = require('./music-library');

const owner = { role: 'owner', authenticated: true };
const file = { kind: 'owner_uploaded_file', fileId: 'upload-1', rightsConfirmed: true, title: 'Demo', artist: 'Artist' };

test('recognizes Arabic request to add songs to library', () => {
  const plan = planMusicLibraryCommand('حمّل أغاني للمكتبة');
  assert.equal(plan.supported, true);
  assert.equal(plan.destination, 'music-library');
  assert.equal(plan.verifyAfterUpload, true);
});

test('rejects non-owner before touching adapter', async () => {
  let called = false;
  const result = await executeMusicLibraryCommand({ actor: { role: 'user', authenticated: true }, query: 'أضف أغنية للمكتبة', source: file, addToLibrary: async () => { called = true; } });
  assert.equal(result.error, 'owner_only');
  assert.equal(called, false);
});

test('requires explicit rights confirmation and valid source', () => {
  assert.equal(validateMusicSource({ ...file, rightsConfirmed: false }), 'rights_confirmation_required');
  assert.equal(validateMusicSource({ ...file, kind: 'random_url' }), 'unsupported_or_unverified_source');
});

test('requires license evidence for licensed remote downloads', () => {
  const source = { kind: 'licensed_download_url', url: 'https://example.org/song.mp3', title: 'Demo', artist: 'Artist', rightsConfirmed: true };
  assert.equal(validateMusicSource(source), 'license_reference_required');
  assert.equal(validateMusicSource({ ...source, licenseReference: 'CC-BY-4.0' }), null);
});

test('reports success only after storage adapter verifies saved item', async () => {
  const result = await executeMusicLibraryCommand({
    actor: owner, query: 'أضف أغنية للمكتبة', source: file,
    addToLibrary: async input => {
      assert.equal(input.destination, 'music-library');
      assert.equal(input.ownerOnly, true);
      return { saved: true, songId: 'song-123' };
    },
  });
  assert.equal(result.ok, true);
  assert.equal(result.verified, true);
  assert.equal(result.songId, 'song-123');
});

test('does not claim success when adapter cannot verify storage', async () => {
  const result = await executeMusicLibraryCommand({
    actor: owner, query: 'أضف أغنية للمكتبة', source: file,
    addToLibrary: async () => ({ saved: false }),
  });
  assert.equal(result.error, 'library_save_not_verified');
});
