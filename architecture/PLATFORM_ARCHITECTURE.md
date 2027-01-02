# NEXORA cross-device platform architecture

**Target:** one NEXORA product experience across Android phones, iPhone, tablets, laptops and desktop browsers.

**Current baseline observed on main:** the application is delivered as a static GitHub Pages site with a large single `index.html`, RTL Arabic document metadata, viewport metadata, a web manifest and responsive CSS media queries. No `package.json`, Vite configuration or Playwright configuration was found at the inspected root paths. This is a baseline observation, not a full codebase audit.

## Non-negotiable architecture decisions

1. **One product, responsive layouts.** Do not fork feature behavior by device. Use progressive enhancement and responsive breakpoints; only use platform-specific adapters for capabilities that genuinely differ (push, install, file/media capture, permissions).
2. **Keep the live experience stable.** Refactor in small, reversible vertical slices. Do not replace the current entry point or visual identity in a broad rewrite. Preserve Arabic RTL, current branding, navigation order, covers and color decisions unless an independently reviewed change is approved.
3. **Separate concerns.** Over time separate UI composition, domain logic, data access, platform capabilities and background jobs. Keep the current static hosting entry point working while extracting modules behind regression tests.
4. **Backend contracts first.** Define typed/validated request and response contracts, authorization on the server, explicit ownership checks, idempotency for mutations and observable failure states. Never rely on hidden UI controls as authorization.
5. **Responsive by content, not device names.** Layouts must work at 320 CSS px and above, at tablet widths, and at wide desktop widths. Avoid fixed page widths and horizontal overflow. Respect safe areas, dynamic viewport height, keyboard resize and touch target sizing.
6. **Accessibility and internationalization.** Arabic RTL remains first-class; preserve semantic controls, keyboard navigation, visible focus, screen-reader labels, zoom and text scaling. Do not hard-code layout assumptions that break future locales.
7. **Performance and resilience.** Lazy-load non-critical media, avoid blocking startup, provide loading/empty/error/offline states, and use bounded retries. Cache only safe public assets; never cache private account data in a shared cache.
8. **Security and privacy.** Least privilege, RLS, server-side owner checks, secure session handling, CSP and dependency review. No secrets in client bundles, URLs, logs or analytics.
9. **Quality gates.** Every feature change runs static checks, unit/contract tests, accessibility checks and browser tests at mobile/tablet/desktop viewports. Release gates also include real-device smoke tests on Android and iOS where available.
10. **No unsupported claims.** A browser viewport test is not a physical-device test. A PWA manifest is not a native iOS/Android app. A passing contract test is not production integration.

## Supported target matrix

| Class | Minimum test viewport | Required checks |
|---|---:|---|
| Small phone | 320 × 640 CSS px | no horizontal page overflow, auth and navigation usable, keyboard does not hide primary actions |
| Typical phone | 360 × 800 | feed, media, forms, dialogs, safe areas |
| Large phone | 430 × 932 | responsive media and navigation, portrait/landscape |
| Tablet | 768 × 1024 | balanced columns, no stretched controls, touch targets |
| Laptop | 1280 × 800 | readable content width, keyboard navigation, multi-column layouts |
| Desktop | 1440 × 900 and above | dashboard density, large-screen spacing, no fixed-width breakage |

Test current and previous major versions of Chromium/Android Chrome, Safari/iOS, Firefox and Edge when the relevant automation/device infrastructure is available.

## Delivery sequence

- **Gate A – baseline:** inventory routes, DOM IDs, styles, scripts, backend calls, storage, permissions and service worker behavior; capture screenshots and smoke-test existing journeys.
- **Gate B – responsive foundation:** establish design tokens, content containers, breakpoints, safe-area and focus rules; test without changing the visual identity.
- **Gate C – modular extraction:** move one feature at a time behind regression tests; no big-bang rewrite.
- **Gate D – cross-browser automation:** establish Playwright projects for Chromium, Firefox and WebKit plus viewport matrix and accessibility checks.
- **Gate E – device validation:** Android and iOS physical-device testing, install/update/offline/push/media permissions and keyboard behavior.
- **Gate F – release operations:** staged rollout, monitoring, error reporting, rollback and documented release evidence.

## Current blockers to a true universal guarantee

The current repository inspection alone does not prove iOS Safari compatibility, physical-device behavior, tablet/desktop layout correctness, offline reliability, push delivery or performance at scale. These require automation setup and real device/browser testing. GitHub Pages remains static hosting; backend services and background workers must be operated separately and securely.
