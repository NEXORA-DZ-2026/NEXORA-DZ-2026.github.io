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

This module is not a live ad server, billing engine, database adapter or UI. Before enabling customer campaigns, NEXORA must implement and test:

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
