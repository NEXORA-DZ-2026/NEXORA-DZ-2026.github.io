'use strict';

// Owner-only music-library ingestion planner.
// Actual storage is delegated to a trusted server adapter; this module never downloads
// third-party copyrighted media or treats an arbitrary URL as proof of permission.

function normalize(value) {
  return String(value || '').toLowerCase().normalize('NFKC')
    .replace(/[أإآ]/g, 'ا').replace(/ى/g, 'ي')
    .replace(/[ًٌٍَُِّْـ]/g, '').replace(/[؟?!.,،]/g, ' ').trim();
}

function planMusicLibraryCommand(query) {
  if (typeof query !== 'string' || !query.trim()) throw new TypeError('query_required');
  const q = normalize(query);
  const asksAdd = /اضف|اضافة|حمل|تحميل|ارفع|رفع|نزّل|نزل|ادخل/.test(q) &&
    /اغنيه|اغاني|موسيقي|مكتبه|المكتبه|مكتبة|المكتبة|music|song|library/.test(q);
  if (!asksAdd) return Object.freeze({ supported: false, reason: 'music_add_intent_not_detected' });
  return Object.freeze({
    supported: true,
    action: 'add_to_music_library',
    requiresOwner: true,
    acceptedSources: ['owner_uploaded_file', 'licensed_download_url', 'public_domain_source'],
    requiresRightsConfirmation: true,
    requiredMetadata: ['title', 'artist'],
    destination: 'music-library',
    verifyAfterUpload: true,
  });
}

function validateMusicSource(source) {
  if (!source || typeof source !== 'object') return 'music_source_required';
  if (!['owner_uploaded_file', 'licensed_download_url', 'public_domain_source'].includes(source.kind)) {
    return 'unsupported_or_unverified_source';
  }
  if (source.rightsConfirmed !== true) return 'rights_confirmation_required';
  if (source.kind === 'owner_uploaded_file' && !source.fileId) return 'uploaded_file_required';
  if (source.kind !== 'owner_uploaded_file') {
    if (typeof source.url !== 'string' || !/^https:\/\//i.test(source.url)) return 'https_source_url_required';
    if (source.kind === 'licensed_download_url' && !source.licenseReference) return 'license_reference_required';
    if (source.kind === 'public_domain_source' && !source.publicDomainEvidence) return 'public_domain_evidence_required';
  }
  if (typeof source.title !== 'string' || !source.title.trim()) return 'song_title_required';
  if (typeof source.artist !== 'string' || !source.artist.trim()) return 'artist_required';
  return null;
}

async function executeMusicLibraryCommand({ actor, query, source, addToLibrary } = {}) {
  if (!actor || actor.role !== 'owner' || actor.authenticated !== true) {
    return Object.freeze({ ok: false, error: 'owner_only' });
  }
  const plan = planMusicLibraryCommand(query);
  if (!plan.supported) return Object.freeze({ ok: false, error: plan.reason });
  const validationError = validateMusicSource(source);
  if (validationError) return Object.freeze({ ok: false, error: validationError });
  if (typeof addToLibrary !== 'function') throw new TypeError('music_library_adapter_required');
  const result = await addToLibrary({
    source: { ...source },
    destination: 'music-library',
    ownerOnly: true,
    verifyAfterUpload: true,
  });
  if (!result || result.saved !== true || !result.songId) {
    return Object.freeze({ ok: false, error: 'library_save_not_verified' });
  }
  return Object.freeze({
    ok: true,
    action: 'added_to_music_library',
    songId: result.songId,
    title: source.title,
    artist: source.artist,
    destination: 'music-library',
    verified: true,
  });
}

module.exports = { planMusicLibraryCommand, validateMusicSource, executeMusicLibraryCommand };
