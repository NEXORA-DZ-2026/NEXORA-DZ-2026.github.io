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
