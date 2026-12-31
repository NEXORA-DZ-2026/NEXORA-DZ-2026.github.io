# NEXORA — Software Ownership and Replacement Plan v1

**Status:** engineering plan; not a claim that the listed replacements are already implemented.  
**Branch:** `ai/nexora-ai-foundation`  
**Production safety:** no production deployment, migration, DNS change, purchase, or service shutdown is authorized by this document.

## 1. Non-negotiable objective

NEXORA must own and control its application source, business logic, data model, APIs, deployment definitions, build/release process, operational credentials, backups, and recovery procedures. The platform must be portable to infrastructure selected and controlled by NEXORA.

“Own software” does not require rewriting every low-level library. Permitted dependencies must be explicitly inventoried, license-reviewed, replaceable where practical, and never misrepresented as software authored by NEXORA. Third-party hosted services must be treated separately from software libraries.

## 2. Evidence-based current baseline

The following observations were made from source files on this development branch; this is a source inspection, not a complete runtime/network audit:

- The web app is currently published through GitHub Pages. Its HTML contains canonical, Open Graph, Twitter and structured-data URLs on `nexora-dz-2026.github.io`.
- The HTML loads the Supabase JavaScript client from jsDelivr and contains Supabase integration references. The current backend therefore remains dependent on Supabase services and SDK behavior.
- The HTML includes the Google AdSense loader. Advertising is an external service dependency.
- The PWA manifest and service worker use relative app paths, which is a useful portability foundation, but the service worker currently caches the app shell under the current origin.
- The AI production functions documented in the dependency audit still call hosted OpenAI APIs. The private runtime foundation is not yet deployed or connected to a private model.
- GitHub currently hosts source control and the existing Pages website. Moving hosting does not remove the need for source-control, build, signing, and release alternatives.

This list is intentionally incomplete. A full inventory still needs browser network capture, repository-wide source scanning, Supabase function/database/storage/auth review, Android build and update-path review, DNS/domain review, and operational secret/configuration review.

## 3. Ownership boundaries

| Layer | Target state | Replacement / proof required |
|---|---|---|
| Web frontend | NEXORA-maintained source and reproducible build | Build from a clean checkout; deploy the same artifact to a NEXORA-controlled host |
| Android app | NEXORA-maintained source, package identity and signed release process | Reproducible build, protected signing keys, tested update and rollback |
| Domain and DNS | Domain registered to the NEXORA owner/entity and DNS under its control | Verified ownership, exportable records, TLS renewal and recovery |
| API/backend | NEXORA-authored business APIs and service contracts | Integration tests; no hidden browser-to-vendor business logic |
| Authentication | NEXORA-controlled identity lifecycle and recovery | Password/OTP security tests, abuse controls, migration and account recovery |
| Database | Portable schema, migrations and documented operations | Restore drill, integrity checks, migration rehearsal and export validation |
| Object storage/CDN | Portable object layout and signed-access policy | Bulk export/import test, checksums, access-control tests |
| Realtime/messages/notifications | NEXORA-owned event contracts and delivery logic | Offline/retry/idempotency tests; provider adapters replaceable |
| AI | NEXORA-owned orchestration and private inference adapters/models | Model provenance/license, benchmark, privacy review and fail-closed tests |
| Build/CI/release | Reproducible pipeline with exportable definitions | Build and release from a second controlled runner |
| Monitoring/security | NEXORA-owned logs, alerts, audit and incident procedures | Alert drills, log export, access review and recovery exercise |

## 4. Migration sequence — no big-bang cutover

1. **Inventory and containment:** enumerate every external origin, SDK, API, webhook, identity provider, storage bucket, DNS record, signing dependency and scheduled job. Mark each as essential, optional, replaceable, or legally/technically unavoidable.
2. **Portability first:** remove hard-coded deployment origins from application metadata and configuration. Use environment-specific public base URLs and relative same-origin assets. Add a build check that rejects accidental production URLs in development artifacts.
3. **NEXORA-controlled web delivery:** prepare a static build artifact and deployment instructions that work on a host selected by NEXORA. Verify PWA install, service-worker scope, caching, deep links, TLS, Android WebView behavior and rollback before changing the live domain.
4. **Backend abstraction:** move business rules behind NEXORA API contracts. Keep the existing backend as an adapter while a replacement is developed. No client should need to know which database or storage vendor serves the API.
5. **Data and identity portability:** document schemas and ownership, export users/data/files securely, test imports in an isolated environment, reconcile counts and checksums, and rehearse rollback. Never copy production personal data into a new provider without explicit authorization and privacy review.
6. **Replace managed services one at a time:** auth, database, storage, realtime, notifications, analytics and advertising each require independent acceptance tests. Optional services can be removed rather than replaced.
7. **Private AI and compute:** connect the private runtime only after a licensed model and suitable hardware are available and evaluated. No external inference fallback.
8. **Operational independence:** backup/restore, monitoring, incident response, key rotation, deployment, DNS recovery and release signing must be documented and rehearsed.

## 5. Definition of done for leaving a provider

A provider is not considered replaced merely because a new URL exists. The replacement must pass all of the following:

- Feature parity for the required user journeys, including Arabic RTL and Android/PWA behavior.
- Data export/import reconciliation, file checksum validation and restore drill.
- Security tests for authentication, authorization, rate limits, secrets, CORS, CSRF where applicable, and audit logging.
- Load and failure tests appropriate to expected usage.
- Monitoring, backup retention, recovery-time and recovery-point targets documented and exercised.
- Rollback to the old service tested.
- No production traffic cutover until the owner explicitly approves it.
- Old service remains available until the new service has demonstrated stable operation and the rollback window is closed.

## 6. External software and licenses

Maintain a software bill of materials (SBOM) for every release. For each dependency record: name, exact version, source, license, modifications, update policy, known vulnerabilities, whether it runs in the browser/server/mobile app, and a replacement strategy.

NEXORA-authored code, third-party open-source code, and hosted third-party services must be labeled distinctly. Open-source components may be used only under their applicable licenses and notices. Do not copy proprietary code or bypass license terms in pursuit of independence.

## 7. Immediate engineering work

- Build a repository-wide external-dependency inventory, including HTML script/style imports, fetch/WebSocket endpoints, SDKs, service-worker resources, Supabase functions and Android configuration.
- Replace hard-coded GitHub Pages canonical/social metadata with build-time public-origin configuration.
- Remove or isolate optional advertising integration if the owner chooses to discontinue it.
- Define NEXORA-owned API contracts before replacing Supabase internals.
- Add clean-build, dependency-license, secret-scanning, and external-origin checks to CI.
- Produce a provider-by-provider migration matrix with data classification, effort, outage risk, cost, and rollback.

## 8. Explicit non-actions

This plan does not authorize purchasing a domain, hosting, hardware, or subscriptions; deploying new production services; changing DNS; migrating personal data; disabling GitHub Pages, Supabase, or OpenAI-backed production functions; or merging this branch into `main`.
