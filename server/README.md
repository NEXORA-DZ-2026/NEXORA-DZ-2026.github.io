# NEXORA Core — isolated foundation

This is the first development-only server slice. It is intentionally small and has
no connection to production services, credentials, user data, or the public app.

## Requirements

- Node.js 22 or newer
- No third-party runtime packages

## Run locally

From the repository root:

```sh
node server/index.mjs
```

The server binds to `127.0.0.1:8080` by default. Optional overrides:

- `NEXORA_HOST`: bind address (default `127.0.0.1`)
- `NEXORA_PORT`: port from 0 to 65535 (default `8080`; 0 asks the OS for a free port)

Do not expose this scaffold to the public internet. Setting a public bind address
does not make it production-ready.

## Initial endpoints

- `GET /healthz`: process liveness only.
- `GET /readyz`: intentionally returns HTTP 503 until required dependencies and
  their real readiness checks exist.
- `POST /v1/session/exchange`: exchanges an upstream token accepted by the injected trusted verifier for a NEXORA session.
- `POST /v1/session/refresh`: rotates the refresh token and access token; replay of a consumed refresh token revokes that token family.
- `POST /v1/session/revoke`: revokes the active NEXORA session associated with the bearer access token.
- `GET /v1/me`: requires a valid NEXORA session token or a bearer token accepted by the trusted verifier and returns normalized principal fields.
- `GET /v1/tenants/:tenantId`: requires a verified principal whose tenant ID exactly matches the requested tenant; cross-tenant access is denied.
- `GET /v1/owned-ads/selection?placement=feed|stories|video_feed|stores`: authenticated, non-billable selection of one currently eligible paid campaign; selection is not an impression.
- `POST /v1/owned-ads/impressions`: accepts an impression only after a configured trusted viewability-proof verifier succeeds; unavailable verifier fails closed.
- Other paths return a structured 404.

Every response includes a random request ID and conservative baseline response
headers. Session exchange, refresh, and revoke endpoints also have a bounded in-memory
per-peer rate limit (20 requests per minute per endpoint). This is a development
safety guard only: limits reset on restart and are not shared across instances; a
production deployment must use a trusted edge or shared atomic limiter. The server
uses the socket peer address and deliberately ignores caller-supplied forwarding headers. The service has no business API, authentication, database, storage,
queue, CORS allowlist, or production deployment configuration yet.

## Tests

```sh
node --test server/test/*.test.mjs
```

Tests use only Node's built-in test runner and an ephemeral loopback port.

## Session storage limitation

The default server still uses the in-memory session manager. A PostgreSQL-backed manager is available as an injectable adapter: `createPersistentSessionManager({ store })` in `server/core/persistent-sessions.mjs`, paired with `createPostgresSessionStore(pool)` in `server/core/postgres-session-store.mjs`. Inject it through `createNexoraServer({ verifyAccessToken, sessionManager })` or `startNexoraServer({ verifyAccessToken, sessionManager })`. The PostgreSQL adapter uses parameterized queries, stores token digests rather than raw credentials, wraps writes in transactions, and locks refresh-token/session rows during rotation. Its real PostgreSQL integration and concurrent-refresh replay test passed in GitHub Actions against an ephemeral PostgreSQL 16 service. The adapter is not configured as the default, and the migration has not been applied to any NEXORA production database. Production activation still requires a dedicated least-privilege DB role, expiry cleanup, backup/restore drills, monitoring, operational deployment design, and independent security review. Never log or persist raw access/refresh tokens.

## Audit logging boundary

The default audit logger emits a strict allowlist of metadata-only events. A separate
PostgreSQL sink adapter and migration now provide a durable-storage path for those
records: `createPostgresAuditSink(pool)` in
`server/core/postgres-audit-sink.mjs`, with schema in
`server/migrations/002_audit_events.sql`. The adapter rejects additional fields and
uses parameterized inserts; the table intentionally has no subject, email, phone, IP,
token, credential, request-body, or arbitrary JSON columns. It is not connected to
the default server, no migration has been applied to production, and retention,
INSERT-only grants, monitoring, and controlled audit access still require review.


## Storage cleanup outbox foundation

A durable cleanup-job schema and PostgreSQL queue adapter are available in
`server/migrations/003_storage_cleanup_jobs.sql` and
`server/core/postgres-storage-cleanup-queue.mjs`. The adapter validates bucket,
source type, and object paths; creates idempotent jobs; leases work with
`FOR UPDATE SKIP LOCKED`; and supports bounded retries, capped backoff, and
dead-letter handling for exhausted leases.

**This is a queue foundation, not an active cleanup worker.** It does not call
Supabase Storage and is not connected to post/story/music deletion. A caller must
enqueue the exact object paths using the same transaction-bound PostgreSQL client
as the parent-row deletion, so the parent delete and outbox insert commit or roll
back together. Never enqueue cleanup for a still-referenced/shared object. A
separately authorized worker must remove the object, treat already-absent objects
as successful idempotent removal, and only then mark the job complete. It must
record sanitized error codes, not raw provider responses or credentials.

The migration has not been applied to any database. No production Storage objects
have been listed, uploaded, or deleted. Before enabling this path, add real
PostgreSQL integration tests for transaction rollback, concurrent claims,
expired leases, retry exhaustion, duplicate enqueue, and a fake Storage adapter
with success/timeout/not-found cases; then wire each product deletion path with
ownership/reference checks and verify behavior on a disposable environment.


## Security boundary

This is not a complete gateway and must not be treated as an internet-facing API.
Before adding business routes, implement and test authentication, authorization,
tenant isolation, request/body limits, distributed production rate limiting,
durable audit delivery/monitoring, secret handling, dependency controls, and a
threat model. Readiness must remain closed until every mandatory dependency is
actually checked.

No production cutover, DNS change, provider shutdown, or data migration is part
of this scaffold.

## Real PostgreSQL integration test (isolated database only)

The Core Server GitHub Actions workflow runs the real session-store test against an
ephemeral PostgreSQL 16 service on matching pull requests. The test is also skipped
locally unless `NEXORA_TEST_DATABASE_URL` is set. To run it manually, use a disposable
PostgreSQL database named exactly `nexora_test` on a loopback host (the test refuses
remote hosts and other database names). Do not point it at Supabase or any production
database.

From the repository root, with Node.js 22 and a PostgreSQL server available:

```sh
npm install --prefix server --no-save --package-lock=false pg@8
NEXORA_TEST_DATABASE_URL='postgres://USER:PASSWORD@127.0.0.1:5432/nexora_test' \
  node --test server/test/postgres-session-store.integration.test.mjs
```

The test refuses non-loopback database hosts and requires the database name to be
exactly `nexora_test`. It applies the session schema to that dedicated database,
creates a synthetic session, verifies that a fresh manager instance can authenticate
it (simulated process restart), and races two refresh requests using the same refresh
token. It expects exactly one rotation result and verifies that replay detection
revokes the whole token family. It removes its synthetic session afterward. The
database and schema are disposable test resources; do not reuse a database containing
valuable data.

GitHub Actions provisions a disposable PostgreSQL service for this test; it does not
use production credentials or Supabase. Fake-pool tests validate SQL contracts but
are not evidence of real PostgreSQL concurrency behavior. Passing the real
integration test is required before considering durable sessions for production.


## Storage archive restore rehearsal

The Storage export verifier also has a CI-only synthetic archive restore test. It creates a fixture export, packages it, extracts it into a separate empty temporary directory, and verifies restored object bytes plus the metadata/manifest relationship and SHA-256 values. This validates the archive/file round trip without connecting to Supabase. It is not a live Storage API restore and does not restore Supabase-managed ownership, original timestamps, policies, Auth, or Edge Functions.

## Cross-platform video rendition planner (development-only)

`server/core/video-renditions.mjs` currently provides version-1 platform rendition
profiles and a deterministic, non-destructive crop/edit-plan generator. It supports
initial TikTok vertical, YouTube landscape/Shorts, Facebook square/Reels, and Instagram
Reels output profiles. The planner validates source dimensions, duration, and SHA-256;
records the source asset identity; computes a crop window from a supplied focal point;
flags low-confidence framing for creator review; and preserves source duration rather
than silently trimming content.

**This is a planning component only. It does not decode, crop, encode, render, upload,
or publish video.** It does not perform AI subject detection/tracking, caption/audio
layout, platform API upload, or device playback validation. Platform profiles are
initial presets and must be checked against current official platform requirements
before release. The source master must remain immutable; actual rendering belongs in
a separately tested worker that consumes these edit plans and writes new rendition
assets.

Run the focused tests with:

```sh
node --test server/test/video-renditions.test.mjs
```

## FFmpeg rendition rendering worker (development-only)

`server/core/video-renderer.mjs` adds a single-rendition MP4 rendering primitive
using locally installed `ffmpeg` and `ffprobe` binaries. It probes the source,
computes a non-destructive crop from the selected profile/focal point, writes a
separate temporary output, validates dimensions/audio/duration, and atomically
renames the validated output into a new destination. It hashes both source and
output and refuses to overwrite an existing destination or use the source path
as the output path.

Install FFmpeg/FFprobe on the worker host before invoking this function. The
function accepts explicit binary paths and an injectable process runner for tests.
It is not wired to an HTTP route, queue, Supabase Storage, user authorization,
quotas, or a deployed worker. It does not yet perform AI subject tracking,
subtitle/safe-area adaptation, timeline editing, platform publishing, or real
device playback validation. The current automated tests use a controlled fake
process runner and synthetic media bytes; they validate orchestration and safety
contracts, not actual codec quality or FFmpeg binary compatibility.

Run focused tests:

```sh
node --test server/test/video-renditions.test.mjs server/test/video-renderer.test.mjs
```
\n

## Real FFmpeg smoke test (CI)

The Core Server CI job installs the Ubuntu FFmpeg/FFprobe packages and runs
`server/test/video-renderer-smoke.test.mjs`. The test creates a short synthetic
test-pattern video with an audio tone, then invokes the real renderer to encode
TikTok vertical, YouTube Shorts, YouTube landscape, and Facebook square MP4 files.
Each output is re-probed by FFprobe and checked for exact dimensions, audio,
duration validity, and a SHA-256 digest. The original synthetic master is checked
byte-for-byte after all renditions complete.

This is real codec execution in an isolated CI runner, not a visual-quality review,
not a user-video test, not Android playback, and not evidence that a production
worker, queue, or Storage integration exists. The feature remains open until
real creator media, framing quality, Android playback, and the remaining
acceptance criteria are tested.


## Multi-platform rendition batch (development-only)

`server/core/video-rendition-batch.mjs` orchestrates multiple independent renditions
from one source master. It runs sequentially to bound worker resource pressure,
continues after an individual target fails, returns per-target outcomes, rejects
duplicate/aliased destinations, and verifies the source SHA-256 before and after
each render. If the source changes during a render, the affected output is removed
and marked failed. This is still a local orchestration primitive: it is not wired
to authenticated API requests, a durable generation queue, private object storage,
creator editing UI, or a deployed worker.

Focused tests:

```sh
node --test server/test/video-rendition-batch.test.mjs
```


## Durable video rendition job queue (development-only)

`server/migrations/004_video_rendition_jobs.sql` defines a private PostgreSQL
queue table in the unexposed `nexora_core` schema. The migration is a file only;
it has not been applied to Supabase or production. The backend adapter
`server/core/postgres-video-rendition-queue.mjs` provides idempotent enqueue,
bounded `FOR UPDATE SKIP LOCKED` claims, random lease tokens, lease heartbeat/renewal, lease-guarded completion/failure
that rejects expired workers, capped exponential retry, exhausted-lease dead
lettering, owner-scoped job status, and owner-scoped cancellation before claim. Source paths must be prefixed by
the owner UUID and source bucket/targets are allowlisted. The adapter does not
download source media, invoke FFmpeg, call Storage, expose HTTP endpoints, or
provision worker credentials.

Unit contract tests:

```sh
node --test server/test/postgres-video-rendition-queue.test.mjs
```

A separate CI integration test applies this migration only to the ephemeral
local PostgreSQL database named `nexora_test`, then exercises real enqueue,
claim, idempotency, stale-lease rejection, completion, cancellation and cleanup.
No production database credentials are used.


## Isolated rendition worker orchestration (development-only)

`server/core/video-rendition-worker.mjs` adds a one-job worker processor that
claims a leased queue job, downloads the source through an injected Storage
adapter, verifies the exact SHA-256 recorded at enqueue, invokes the tested
multi-rendition renderer, uploads each output as a new non-upserted object,
and records a manifest through the lease-guarded queue completion call. It
renews the lease while long work runs, records partial success when one target
upload fails, and removes already-uploaded objects if durable completion is
rejected. Temporary workspaces are removed after each job.

The worker is not deployed or connected to a real Storage adapter. The target
bucket `nexora-generated-media` has not been provisioned. It does not yet
perform AI subject tracking, subtitle/safe-area adaptation, creator timeline
editing, or platform publishing. Unit tests use fake Storage and renderer
adapters; a real-media worker integration smoke test and Android playback
remain required.


The Core Server CI workflow also runs
`server/test/video-rendition-worker-smoke.test.mjs` with actual FFmpeg binaries.
It generates a synthetic audiovisual master, uses a local fake private-Storage
adapter to transfer bytes, invokes the worker orchestration for portrait and
landscape outputs, verifies MP4 containers and the stored result manifest, and
checks that the source master remains byte-identical. This is a CI integration
test with a fake Storage boundary; it is not a live Supabase Storage test.


## Privacy-safe artist analytics aggregation (development-only)

`server/core/artist-analytics.mjs` validates normalized first-party playback-session records and produces aggregate song/music-video metrics. It requires explicit consent, pseudonymous SHA-256 actor and session hashes, valid traffic-quality status, bounded media/consumption durations, and a single asset/media type per report. It deduplicates event/session identifiers, excludes invalid or pending traffic, suppresses unique-audience counts below a configurable cohort threshold, and returns no individual identities.

Focused tests:

```sh
node --test server/test/artist-analytics.test.mjs
```

This is not connected to a real event collector, database, consent UI, HTTP endpoint, dashboard, exports, retention/deletion workflow, or external-platform APIs. It does not identify individual viewers/listeners. No production database or user data is modified.


## Customer campaign intake and approval gate (development-only)

`server/core/campaign-intake.mjs` validates HTTPS destination URLs, classifies known social-platform hosts, rejects obvious local/private IP destinations and credential-bearing URLs, and creates a customer-owned campaign request with selected platforms, objective, duration, budget and rights confirmation. The approval validator requires explicit approval of creatives, platforms/audience, schedule and budget, but deliberately leaves both spending and launch authorization false. It does not create advertisements, charge payments, publish posts, resolve redirects, fetch customer URLs, or call advertising APIs.

**Security boundary:** URL syntax checks are not an SSRF defense by themselves. Before any server-side URL preview or redirect resolution, a production worker must resolve and validate every DNS result and redirect hop, block private/reserved address ranges at connection time, defend against DNS rebinding, and enforce outbound network controls. Platform availability, ad-account authorization, objective support and destination eligibility must be checked against official platform APIs and current policies. Unsupported actions require an honest manual handoff. No customer credentials or OTPs may be collected.

Focused tests:

```sh
node --test server/test/campaign-intake.test.mjs
```

This is an isolated validation foundation only. It is not connected to customer accounts, campaign persistence, payment capture, creative generation, platform ad APIs, campaign delivery, reporting or a public UI. No campaign has been launched and no money has been spent.


## Supabase Auth access-token verification

The Core entry point can now verify incoming Supabase access tokens by calling the
configured project's trusted `/auth/v1/user` endpoint. It never decodes an
unverified JWT and never trusts `user_metadata` for roles. The owner role is granted
only when the Auth-verified user UUID exactly matches the server-side
`NEXORA_OWNER_USER_ID` setting.

Required server-only environment variables:

- `NEXORA_SUPABASE_URL`: HTTPS Supabase project URL.
- `NEXORA_SUPABASE_ANON_KEY`: project anon/publishable key, kept in server configuration.
- `NEXORA_TENANT_ID`: fixed NEXORA tenant identifier.
- `NEXORA_OWNER_USER_ID`: the verified owner UUID.

If any value is absent, the verifier is not configured and protected routes fail
closed. Never put these settings in `index.html`, client JavaScript, Git, or logs.
The anon key is not a service-role key; database access still requires a separately
configured least-privilege PostgreSQL role and adapter. This verifier does not make
the Core server production-ready or safe to expose publicly by itself.

Focused tests:

```sh
node --test server/test/supabase-access-token-verifier.test.mjs
```
