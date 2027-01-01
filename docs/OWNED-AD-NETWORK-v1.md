# NEXORA-owned advertising network — development slice

## Business model boundary

NEXORA's first-party inventory consists only of placements rendered inside NEXORA (for example, feed, stories, video feed and stores). Campaign fees paid for these placements are NEXORA-owned inventory revenue; they are not TikTok/Meta/Google media spend. External-platform campaigns remain a separate optional product and must disclose external media spend independently from NEXORA service revenue.

## Implemented policy primitive

`server/core/owned-ad-network.mjs` is a side-effect-free policy module that:

- accepts only paid, payment-verified campaigns with approved creative and an embedded NEXORA mark;
- restricts delivery to explicit NEXORA-owned placements;
- applies country, region and language targeting;
- enforces campaign windows, per-viewer daily frequency caps and daily impression targets;
- paces delivery least-served-first to avoid starving lower-volume campaigns;
- accepts billable impressions only when at least 50% of the creative is visible for at least one second;
- keeps external-platform spend at zero for internal inventory; and
- calculates gross campaign revenue, optional creator payout and NEXORA net revenue separately.

## Critical integration requirements — not yet implemented

This module and its PostgreSQL adapter are still not a live ad server, production billing engine or connected customer UI. Before enabling customer campaigns, NEXORA must implement and test:

1. Private database tables for inventory slots, campaign state, delivery counters, viewer frequency caps, event deduplication and immutable billing ledger entries.
2. Atomic server-side impression deduplication keyed by campaign, viewer and the applicable day; the client must never supply trusted counters or billing amounts.
3. Server-side authenticated ad-selection and event endpoints with owner/customer authorization, rate limits, abuse detection and audit records.
4. Feed/story/video/store placement integration that calls the server-side selector, labels sponsored content, respects privacy and blocks expired or unpaid campaigns.
5. Payment reconciliation and refunds/credits; no client-submitted payment proof alone may authorize distribution without trusted verification.
6. Creator/publisher contracts and payouts only when a campaign uses third-party inventory. NEXORA-owned inventory does not require a creator payout.
7. Analytics reconciliation, invalid-traffic filtering, retention controls, operational monitoring and load/security tests.
8. A disposable-database migration and RLS/integration tests before any production schema change.

No migration is included or applied, no live campaign was started, no external ad account was connected, and no production deployment was performed by this change.


## Owner-controlled NEXORA brand and content promotion

The owner has a distinct promotion capability, separate from customer-submitted campaigns:

- Promote the NEXORA brand/app itself across supported external channels and websites (TikTok, Instagram, Facebook, YouTube, Snapchat, LinkedIn, Pinterest, X, Threads, Telegram and general websites).
- Select an existing NEXORA video, page, post or account as the campaign subject.
- Select internal placements (feed, stories, video feed, stores) independently from external destinations.
- Keep internal NEXORA inventory spend at zero external media spend; external-platform budgets are tracked separately and require official account authorization/connection and platform eligibility.
- Campaigns require owner role, a trusted lookup proving the selected content exists and is promotable, a valid 3–90 day window, and explicit objective/currency/budget fields.
- This first slice creates a reviewable policy object only. It does not publish, spend, call external ad APIs, or grant owner rights to ordinary members. Launch and spend authorization remain false.


## API and owner-scoped campaign management — 2027-01-01

The isolated NEXORA Core API now exposes these authenticated routes:

- `POST /v1/owned-ads/campaigns`: creates a campaign only after trusted payment and creative verifiers approve it. Client-supplied payment state, amount, owner and creative approval are not trusted.
- `GET /v1/owned-ads/campaigns`: lists only campaigns belonging to the authenticated user.
- `PATCH /v1/owned-ads/campaigns/:id/status`: permits owner-scoped pause, resume from paused, or cancellation; terminal and invalid transitions are rejected.
- `GET /v1/owned-ads/campaigns/:id/analytics`: returns owner-scoped campaign totals, placement breakdown and ledger revenue.
- `GET /v1/owned-ads/revenue`: remains restricted to the platform owner.

The PostgreSQL adapter scopes listing, updates and analytics by the authenticated owner ID. Status transitions are conditional SQL updates; a campaign ID alone does not authorize access. Campaign-management events are recorded in the metadata-only audit log.

CI for commit `e77d0011a3fdb839b4e0e57a5d429afcc41b7c8b` passed:
- NEXORA validation workflow: success.
- Core server workflow: success.
- 176 isolated server tests: 173 passed, 0 failed, 3 skipped.
- Real FFmpeg multi-rendition, worker-to-Storage adapter and branded-image smoke tests: passed.
- PostgreSQL integration, RLS policy regression, backup encryption, Auth schema restore rehearsal and backup CLI compatibility: passed.

## Remaining production gates — do not mark complete

- These routes are not yet connected to the NEXORA app's live customer and owner screens.
- The trusted payment verifier is an injected boundary; no production payment provider, reconciliation, refunds or chargebacks are configured.
- No production database migration or backend runtime deployment has been applied.
- The API does not yet select and insert ads atomically into the live feed, stories, video feed and stores.
- Browser-reported visibility is not sufficient proof for billing. A trusted anti-fraud/viewability event pipeline is still required before charging by impression.
- Campaign expiry policy exists, but no deployed scheduler is connected to pause/complete campaigns at expiry.
- External platform OAuth, advertiser account authorization, official Marketing API approvals, publishing and delivery reporting are not connected.
- No end-to-end tests against the live app, production identity provider, production database or real payment provider have been run.

No production data, database, payment account, external platform account or live deployment was changed by this work.


## Bounded campaign expiry worker — 2027-01-01

The PostgreSQL adapter now exposes `expireCampaigns({limit, at})`. It atomically
claims due active campaigns in a bounded batch using `FOR UPDATE SKIP LOCKED`,
changes their state to `completed`, and returns only minimal campaign metadata.
The worker helper `runOwnedAdCampaignExpiryWorker` performs one pass and reports
whether another batch may remain. Tests cover bounded selection, transaction
boundaries and invalid inputs.

**This is not a deployed scheduler.** No cron, hosted scheduler, process supervisor,
production database connection, or alerting is configured. A trusted scheduler
must invoke the worker repeatedly, monitor failures, and verify that expired ads
are excluded from serving immediately based on `ends_at` even if status cleanup
is delayed. Do not charge for impressions outside the paid time window.


## Trusted viewability event API boundary — 2027-01-01

Added `POST /v1/owned-ads/impressions` as a fail-closed event boundary. The authenticated viewer identity is taken from the verified principal; client-supplied viewer IDs, visibility ratios and durations are ignored. A configured `verifyOwnedAdViewability` adapter must validate the opaque proof token and return verified visibility measurements before the PostgreSQL impression adapter is called. Missing verifier configuration returns HTTP 503; invalid proof returns HTTP 422. This endpoint is not billable until a real anti-fraud verifier is implemented, configured and independently tested against replay, forged proofs, automation, multi-account abuse and cross-device cases. No client-only visibility event is accepted as billing evidence.


## Atomic eligible-ad selection API boundary — 2027-01-01

Added authenticated `GET /v1/owned-ads/selection?placement=feed|stories|video_feed|stores`. The PostgreSQL adapter selects one campaign in a transaction only when payment is verified as paid, campaign status is approved, the paid time window is active, the requested placement is authorized, and daily campaign/viewer frequency caps have not been reached. The campaign row is locked with `FOR UPDATE SKIP LOCKED` to avoid concurrent selectors claiming the same candidate. The response explicitly returns `billable: false`: selection/delivery is not an impression and cannot create revenue. A trusted viewability proof is still required through the separate impression endpoint. Audience targeting, placement-specific creative adaptation, feed insertion and production database/runtime wiring remain out of scope until their inputs and trust boundaries are deployed and tested.
