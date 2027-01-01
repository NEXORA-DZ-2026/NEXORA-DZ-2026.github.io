import test from "node:test";
import assert from "node:assert/strict";
import {
  aggregateArtistPlayback,
  validateArtistAnalyticsRequest,
} from "../core/artist-analytics.mjs";

const hash = (char) => char.repeat(64);
const session = (overrides = {}) => ({
  eventId: "event-001",
  assetId: "song-001",
  mediaType: "song",
  source: "nexora",
  actorHash: hash("a"),
  sessionHash: hash("1"),
  consentRecorded: true,
  trafficQuality: "valid",
  mediaDurationSeconds: 180,
  consumedSeconds: 180,
  completed: true,
  occurredAt: "2027-01-01T12:00:00.000Z",
  ...overrides,
});

test("aggregates valid first-party sessions without exposing identities", () => {
  const events = Array.from({ length: 6 }, (_, index) => session({
    eventId: `event-${index}`,
    sessionHash: hash(String(index + 1)),
    actorHash: hash(index < 3 ? "a" : "b"),
    consumedSeconds: index === 0 ? 90 : 180,
    completed: index !== 0,
  }));
  const result = aggregateArtistPlayback(events, { minimumCohortSize: 2 });
  assert.equal(result.totalPlays, 6);
  assert.equal(result.uniqueListenersOrViewers, 2);
  assert.equal(result.averageConsumedSeconds, 165);
  assert.equal(result.completionRate, 0.8333);
  assert.equal(result.identityDisclosure, "aggregate_only");
  assert.equal("actorHash" in result, false);
  assert.equal("listeners" in result, false);
});

test("deduplicates repeated event IDs and playback session IDs", () => {
  const first = session();
  const duplicateEvent = { ...first };
  const duplicateSession = session({ eventId: "event-002" });
  const result = aggregateArtistPlayback([first, duplicateEvent, duplicateSession]);
  assert.equal(result.totalPlays, 1);
});

test("excludes invalid and pending traffic from published metrics", () => {
  const result = aggregateArtistPlayback([
    session(),
    session({ eventId: "event-002", sessionHash: hash("2"), trafficQuality: "invalid" }),
    session({ eventId: "event-003", sessionHash: hash("3"), trafficQuality: "pending" }),
  ]);
  assert.equal(result.totalPlays, 1);
});

test("suppresses unique audience count below the minimum cohort size", () => {
  const result = aggregateArtistPlayback([session()]);
  assert.equal(result.uniqueListenersOrViewers, null);
  assert.equal(result.uniqueCountSuppressed, true);
});

test("returns zero-safe metrics for an empty report", () => {
  const result = aggregateArtistPlayback([]);
  assert.equal(result.totalPlays, 0);
  assert.equal(result.averageConsumedSeconds, 0);
  assert.equal(result.completionRate, 0);
  assert.equal(result.uniqueCountSuppressed, true);
});

test("rejects missing consent, raw identifiers, invalid duration, and external sources", () => {
  assert.throws(() => aggregateArtistPlayback([session({ consentRecorded: false })]), /consent_required/);
  assert.throws(() => aggregateArtistPlayback([session({ actorHash: "raw-user-id" })]), /invalid_actor_hash/);
  assert.throws(() => aggregateArtistPlayback([session({ consumedSeconds: 9999 })]), /invalid_consumed_duration/);
  assert.throws(() => aggregateArtistPlayback([session({ source: "youtube" })]), /unsupported_source/);
});

test("authorizes analytics access only for the asset owner's authenticated principal", () => {
  assert.deepEqual(
    validateArtistAnalyticsRequest({ ownerId: "user-1", assetId: "song-1", principal: { subject: "user-1" } }),
    { ownerId: "user-1", assetId: "song-1" },
  );
  assert.throws(() => validateArtistAnalyticsRequest({
    ownerId: "user-1", assetId: "song-1", principal: { subject: "user-2" },
  }), /analytics_owner_forbidden/);
});

test("rejects mixed assets or media types in a single report", () => {
  assert.throws(() => aggregateArtistPlayback([
    session(),
    session({ eventId: "event-002", sessionHash: hash("2"), assetId: "another-song" }),
  ]), /mixed_analytics_report_scope/);
});
