const HASH_PATTERN = /^[a-f0-9]{64}$/i;
const EVENT_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/;
const MEDIA_TYPES = new Set(["song", "music_video"]);
const SOURCES = new Set(["nexora"]);
const MIN_COHORT_SIZE = 5;

function assert(condition, code) {
  if (!condition) throw new TypeError(code);
}

function validateSession(session) {
  assert(session && typeof session === "object" && !Array.isArray(session), "session_required");
  assert(typeof session.eventId === "string" && EVENT_ID_PATTERN.test(session.eventId), "invalid_event_id");
  assert(typeof session.assetId === "string" && EVENT_ID_PATTERN.test(session.assetId), "invalid_asset_id");
  assert(MEDIA_TYPES.has(session.mediaType), "invalid_media_type");
  assert(SOURCES.has(session.source), "unsupported_source");
  assert(typeof session.actorHash === "string" && HASH_PATTERN.test(session.actorHash), "invalid_actor_hash");
  assert(typeof session.sessionHash === "string" && HASH_PATTERN.test(session.sessionHash), "invalid_session_hash");
  assert(typeof session.consentRecorded === "boolean" && session.consentRecorded, "consent_required");
  assert(session.trafficQuality === "valid" || session.trafficQuality === "invalid" || session.trafficQuality === "pending", "invalid_traffic_quality");
  assert(Number.isFinite(session.mediaDurationSeconds) && session.mediaDurationSeconds > 0 && session.mediaDurationSeconds <= 4 * 60 * 60, "invalid_media_duration");
  assert(Number.isFinite(session.consumedSeconds) && session.consumedSeconds >= 0 && session.consumedSeconds <= session.mediaDurationSeconds * 2, "invalid_consumed_duration");
  assert(typeof session.completed === "boolean", "invalid_completion_flag");
  assert(typeof session.occurredAt === "string" && Number.isFinite(Date.parse(session.occurredAt)), "invalid_occurred_at");
  return session;
}

/**
 * Aggregates normalized, consented first-party playback sessions only.
 * It intentionally returns aggregate counts, never actor hashes or identities.
 * External-platform data must use a separate importer and source label.
 */
export function aggregateArtistPlayback(sessions, { minimumCohortSize = MIN_COHORT_SIZE } = {}) {
  assert(Array.isArray(sessions), "sessions_required");
  assert(Number.isInteger(minimumCohortSize) && minimumCohortSize >= 2 && minimumCohortSize <= 1000, "invalid_minimum_cohort");
  const seenEvents = new Set();
  const seenSessions = new Set();
  const valid = [];
  let reportAssetId = null;
  let reportMediaType = null;

  for (const raw of sessions) {
    const session = validateSession(raw);
    if (reportAssetId === null) {
      reportAssetId = session.assetId;
      reportMediaType = session.mediaType;
    }
    assert(session.assetId === reportAssetId && session.mediaType === reportMediaType, "mixed_analytics_report_scope");
    if (seenEvents.has(session.eventId)) continue;
    seenEvents.add(session.eventId);
    if (session.trafficQuality !== "valid" || seenSessions.has(session.sessionHash)) continue;
    seenSessions.add(session.sessionHash);
    valid.push(session);
  }

  const uniqueActors = new Set(valid.map((item) => item.actorHash));
  const totalPlays = valid.length;
  const totalConsumedSeconds = valid.reduce((sum, item) => sum + item.consumedSeconds, 0);
  const completedCount = valid.filter((item) => item.completed).length;
  const uniqueCountVisible = uniqueActors.size >= minimumCohortSize;

  return Object.freeze({
    source: "nexora_first_party",
    mediaType: valid[0]?.mediaType ?? null,
    totalPlays,
    uniqueListenersOrViewers: uniqueCountVisible ? uniqueActors.size : null,
    uniqueCountSuppressed: !uniqueCountVisible,
    averageConsumedSeconds: totalPlays ? Number((totalConsumedSeconds / totalPlays).toFixed(2)) : 0,
    completionRate: totalPlays ? Number((completedCount / totalPlays).toFixed(4)) : 0,
    completedSessions: completedCount,
    reportingSessions: totalPlays,
    identityDisclosure: "aggregate_only",
    generatedAt: new Date().toISOString(),
  });
}

export function validateArtistAnalyticsRequest({ ownerId, assetId, principal }) {
  assert(typeof ownerId === "string" && ownerId.length > 0, "owner_required");
  assert(typeof assetId === "string" && EVENT_ID_PATTERN.test(assetId), "invalid_asset_id");
  assert(principal && typeof principal.subject === "string" && principal.subject.length > 0, "principal_required");
  assert(principal.subject === ownerId, "analytics_owner_forbidden");
  return Object.freeze({ ownerId, assetId });
}
