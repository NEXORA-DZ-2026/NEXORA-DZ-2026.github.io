# NEXORA Owner Video Studio — Product Specification

Status: proposal / isolated development branch only. This document does not enable the feature in production.

## Purpose

Add an owner-only workspace named **NEXORA Studio** (Arabic UI label: **استوديو NEXORA**) where the platform owner can request a complete, polished product-explainer and promotional video. The studio must explain the real NEXORA experience rather than generate a generic advertisement.

Example owner request:
> أنشئ فيديو تعريفياً كاملاً لمنصة NEXORA من فتح التطبيق والتسجيل حتى تسجيل الخروج، واشرح جميع الأقسام والخدمات.

## Core workflow

1. **Inspect the product safely**
   - Read an approved inventory of routes, sections, features, and current cover assets.
   - Capture only approved demo screens from a dedicated demo account and synthetic data.
   - Never inspect or record private customer conversations, real orders, phone numbers, addresses, OTPs, passwords, payment details, or owner secrets.
   - Do not invent screens or claim a feature works unless its current implementation has passed its relevant checks.
2. **Build a storyboard**
   - Opening brand reveal and app launch.
   - Registration and sign-in flow using a pre-seeded demo identity; show no real credentials or OTP.
   - Home screen and navigation.
   - Each approved section, its actual cover, and a short explanation of what it does.
   - Representative user journeys for enabled services.
   - Account/settings and a safe sign-out ending.
   - Closing brand message and call to action.
3. **Prepare production assets**
   - Arabic narration by default, with optional Modern Standard Arabic, Algerian Arabic, French, or English.
   - Accurate subtitles, on-screen labels, scene timing, transitions, and licensed/original background music.
   - Brand palette, logo, typography, and real section cover artwork.
4. **Render and review**
   - Produce a preview first.
   - Let the owner edit scene order, text, narration, duration, and included sections.
   - Run a factual checklist against the approved feature inventory before final render.
   - Export landscape (16:9) and vertical (9:16) versions; square (1:1) may be added when useful.
   - Prefer 1080p output where the available local rendering hardware supports it; report actual resolution and any limitations honestly.
5. **Archive**
   - Save project settings, storyboard, asset references, render status, and final export references in an owner-only library.
   - Allow regeneration after the app UI or features change.

## Owner access and security

- The studio entry point is visible only to the platform owner.
- Enforce authorization on the server/database/API, not only by hiding a menu item.
- Check owner permission again for every capture, render, download, and archive operation.
- Keep demo credentials and secrets out of recordings, logs, source code, and generated subtitles.
- Use synthetic demo data. Never use real customer records as promotional footage.
- Record an audit event for creation, preview, final render, download, and deletion.

## Cost and independence constraints

- No paid API, subscription, hosted rendering service, or purchase may be enabled without the owner's explicit approval.
- Design the pipeline to work with locally controlled/open-source tools where feasible.
- Verify each component's license and model/voice/music rights before use.
- If local hardware cannot render a requested quality or duration, explain the limitation and offer a lower-cost local render profile; never silently send assets to a third party.
- No vendor lock-in: keep the storyboard, scene manifest, subtitles, and source assets in portable formats.

## Truthfulness and quality gates

- Maintain a versioned inventory of real routes/features and their test status.
- Each scene references the exact feature/route it demonstrates.
- If a feature is unimplemented, broken, inaccessible, or unverified, omit it or mark it clearly as a planned feature; never portray it as currently available.
- Require owner approval of the storyboard and preview before final export.
- Validate that the exported video contains no private data, clipped captions, broken navigation, incorrect covers, or unsupported claims.

## Initial acceptance criteria

1. Non-owner accounts cannot see or invoke any studio operation.
2. Owner can submit a natural-language video request and receive an editable storyboard.
3. Storyboard covers app opening, demo registration/sign-in, home, approved sections/covers, and sign-out.
4. Every scene is linked to a real approved route/feature inventory entry.
5. Capture uses synthetic demo data only and masks all credential/OTP fields.
6. A feature marked unverified cannot be narrated as working.
7. Owner can preview, reorder, edit, approve, and regenerate scenes.
8. Export metadata states actual resolution, aspect ratio, duration, and tools used.
9. No external paid service is called by default.
10. Automated tests cover owner authorization, data redaction, scene-to-feature traceability, and export manifest validation.

## Implementation sequence

- Phase A: owner authorization contract, feature inventory schema, synthetic demo mode.
- Phase B: storyboard planner and factual validation; no video rendering yet.
- Phase C: deterministic screen capture and scene assembly.
- Phase D: local narration/subtitles/music pipeline with license checks.
- Phase E: rendering, preview, export, and end-to-end security tests.

This is a specification only. It does not claim that video generation, capture, or export has been implemented.


---

## Owner-wide platform audit — "افحص المنصة فحصاً شاملاً"

The same owner-only studio must also expose a separate **Platform Audit** action. The owner can request a full audit in natural language, for example:

> افحص منصة NEXORA كاملة، واكتب لي كل التفاصيل: ما يعمل، ما لا يعمل، ما ينقص، وأين توجد الأخطاء.

This is a real diagnostic workflow, not a chatbot-generated opinion or a decorative score.

### Audit coverage

Build a versioned inventory of the platform and assess each applicable area:

1. **Application and navigation**
   - Public entry, PWA installation metadata, manifest, service worker/cache behavior, offline fallback, route reachability, broken links, RTL layout, responsive behavior, and visible console/runtime errors.
2. **Authentication and account lifecycle**
   - Registration, sign-in, sign-out, session expiry, account recovery, phone/email verification, role boundaries, and unauthorized access attempts using dedicated synthetic test accounts.
   - Never expose or record passwords, OTP values, access tokens, or recovery secrets.
3. **Feature modules**
   - Social feed, profiles/pages, friend requests, messages/groups, notifications, music, videos/Reels, stories, jobs, promotion, stores, delivery, Aqdili, tracking, owner tools, and every additional module found in the live feature inventory.
   - Test each module's entry point, primary actions, validation, empty/error/loading states, permissions, and cross-module handoffs.
4. **Backend and data integrity**
   - Check schema compatibility, required fields, constraints, indexes where inspectable, row-level security and authorization policies, storage bucket access rules, edge-function/API responses, data consistency, duplicate/replayed actions, and error handling.
   - Use read-only checks by default. Use isolated fixtures and a dedicated test environment for writes.
   - Existing delivery records are test data; do not classify them as genuine customer activity or delete them as cleanup.
5. **Security and privacy**
   - Test role escalation, owner-only endpoints, cross-user data access, exposed secrets, unsafe uploads, public/private storage boundaries, input validation, and sensitive-data leakage.
   - Use non-destructive, authorized checks only. No exploit attempts against third parties, denial-of-service, load stress, or destructive database operations.
6. **Performance and reliability**
   - Measure page/route load timing, failed requests, asset weight, image/media loading, service-worker update behavior, and repeatable responsiveness under a small controlled test load.
   - Do not run stress tests against production.
7. **Accessibility and usability**
   - Check mobile viewport overflow, tap target usability, keyboard focus where applicable, text contrast, Arabic RTL alignment, labels, and confusing or dead-end flows.
8. **Release and operational readiness**
   - Review GitHub Actions results, build/test status, deployment commit, environment/configuration presence without revealing secret values, dependency/license warnings, and mismatch between documented features and implemented/tested features.

### Evidence-driven execution

- Each check must have a stable check ID, scope, timestamp, environment, method, result, and evidence reference (sanitized logs, test output, screenshot, HTTP status, or code location).
- Every feature receives one of: **Passed**, **Failed**, **Needs review**, **Not tested**, or **Not applicable**.
- A check may be marked Passed only when it actually ran and its acceptance condition was met.
- Separate confirmed defects from hypotheses, product gaps, and recommendations.
- Distinguish production-safe read-only observations from tests run only in staging/demo.
- Never infer that an entire module works because its page opens or because a CI unit-test suite passes.
- If access, credentials, device coverage, or tooling prevents a check, report exactly what could not be tested and why.

### Detailed owner report

Return an Arabic report with:

- Overall readiness summary, clearly labelled as an estimate rather than a certification.
- Coverage: modules/checks attempted, passed, failed, blocked, and not tested.
- A module-by-module table with status, evidence, severity, and next action.
- Defects ranked **Critical / High / Medium / Low**, including reproducible steps, affected route/component, likely cause (if known), user impact, and safe remediation.
- Security/privacy findings separated from ordinary UI bugs.
- Missing features and incomplete workflows, distinguished from defects.
- Performance measurements with device/environment and sample size.
- Regression risks and dependencies between fixes.
- A prioritized repair plan: immediate blockers, next fixes, and later improvements.
- A clear list of what was not checked, so the report never implies complete coverage where none exists.

### Repair approval and safety

- Default mode is **audit only**: do not edit production code, database rows, policies, user data, or deployment settings.
- After the report, the owner may explicitly authorize selected fixes.
- Prepare changes on an isolated branch or staging environment, add regression tests, and show a diff/impact summary before any production deployment.
- Require a separate explicit approval for production database changes, security-policy changes, data deletion, or deployment.
- Never automatically delete, reset, migrate, or rewrite real user data during an audit.
- Never use real customer content in screenshots, logs, video scenes, or report attachments; redact personal data and secrets.

### Audit acceptance criteria

1. Only the owner can start, inspect, and retrieve full audit reports; authorization is enforced server-side.
2. The audit inventory discovers and tracks every known platform module and its critical user journeys.
3. Every reported Passed/Failed result links to evidence and a reproducible check.
4. Unexecuted checks are labelled Not tested or Blocked, never Passed.
5. Audit mode performs no production writes or destructive operations.
6. Existing delivery records remain untouched and are treated as test fixtures unless independently verified otherwise.
7. Reports include per-module findings, severity, evidence, limitations, and a prioritized repair plan.
8. Fixes are staged separately and require owner approval before production changes.
9. Tests cover access control, evidence traceability, redaction, audit immutability, and prevention of unauthorized repair actions.

### Implementation sequence

- Phase A: owner authorization, module inventory, audit report schema, redaction rules.
- Phase B: read-only static/configuration checks and CI/deployment evidence collection.
- Phase C: browser-based synthetic-user journeys and UI checks in a controlled environment.
- Phase D: backend/RLS/storage/API checks with read-only probes and isolated test fixtures.
- Phase E: performance/usability sampling, evidence aggregation, and Arabic report generation.
- Phase F: optional repair proposals on an isolated branch, with explicit owner approval gates.

This audit capability is a specification until its checks, evidence collectors, and report generation are implemented and verified. It must not claim that NEXORA has been fully audited merely because the specification exists.
