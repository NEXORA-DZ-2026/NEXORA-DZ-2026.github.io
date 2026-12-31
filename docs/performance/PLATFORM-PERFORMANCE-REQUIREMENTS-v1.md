# NEXORA Platform Performance Requirements v1

Status: requirements and test plan only. These are target thresholds, not measured results.
Scope: every top-level section, nested page, navigation action, notification, and user-visible operation.

## User-visible acceptance targets

Measurements must report p50, p75, and p95, separated by device class, network class, cold/warm cache, and foreground/background state.

| Experience | Target |
|---|---:|
| Warm navigation between already-loaded sections | p75 <= 300 ms; p95 <= 700 ms |
| Section content becomes usable after a warm navigation | p75 <= 500 ms; p95 <= 1.5 s |
| Cold app shell becomes interactive on representative 4G | p75 <= 2.5 s |
| Immediate acknowledgement for a user tap/action | <= 100 ms |
| Simple server-backed action completes | p95 <= 2 s under stable 4G |
| Foreground realtime notification appears after server event | p95 <= 2 s |
| Background push notification appears | target p95 <= 10 s, reported separately because OS/push/network delivery is not fully controlled by the app |

These targets are release gates to measure and tune, not claims that the current production app already meets them. Record actual results and regressions; do not mark a target passed without repeatable measurements.

## Required implementation principles

1. Do not load every section, media library, or heavy dependency during initial startup.
2. Split code by section/page; lazy-load noncritical sections and heavy features.
3. Keep the app shell and navigation responsive; avoid blocking the main thread for network or large media work.
4. Cache only safe, versioned static assets and suitable non-sensitive read data. Revalidate data and never treat stale cache as proof that a write succeeded.
5. Prefetch likely next-page code/data only when bandwidth and device conditions make it beneficial.
6. Use pagination and bounded queries; never fetch unbounded feeds, messages, notifications, or marketplace lists.
7. Compress/resize media appropriately, defer off-screen images, and avoid autoplay downloads.
8. Acknowledge taps immediately with a clear pending state; prevent duplicate submissions; show success only after server confirmation.
9. Use realtime subscriptions where appropriate, reconnect safely, deduplicate events, and provide a refresh fallback. Do not depend on push delivery as the sole source of truth.
10. Keep each section's loading/error/empty states isolated so one slow module cannot freeze the rest of NEXORA.

## Measurement and test plan

- Instrument route start, first usable content, and route settled for every section and nested page.
- Instrument action tap, request start, server response, and visible completion for important workflows.
- Instrument notification event creation, client receipt, and display; separate foreground realtime from background push.
- Run repeatable cold/warm tests on representative Android low/mid-range devices and realistic Algerian 3G/4G networks.
- Test slow network, offline recovery, server timeout, reconnect, large lists, and concurrent notifications.
- Store aggregate timings only; do not log message contents, tokens, personal data, or notification payloads.
- Add CI performance budgets for deterministic frontend bundle size and static checks; keep real-device/network measurements as release evidence.

## Release gate

A section is not performance-verified until its navigation, first usable content, primary actions, and notification paths (where relevant) have measured results. Report p50/p75/p95 and device/network conditions. Any regression beyond target must be documented and fixed or explicitly accepted before release.

## Current evidence

No full-platform real-device latency benchmark is recorded by this document. The current NEXORA AI policy workflow tests backend contracts and worker behavior; it does not establish frontend navigation speed, notification delivery latency, or production performance.
