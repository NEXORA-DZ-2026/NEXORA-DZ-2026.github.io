# NEXORA — Owned Infrastructure & Migration Contract (v1)

**Status:** architecture baseline only; no production migration or server deployment has occurred.  
**Date:** 2027-01-01  
**Principle:** own the application code, service contracts, deployment recipes, data model, operational procedures, and migration path. Do not describe rented compute or third-party facilities as hardware owned by NEXORA.

## 1. Verified repository inventory

The current repository contains:
- A browser PWA served through GitHub Pages (index.html, sw.js, manifest and static assets).
- Android wrapper source under android/.
- Supabase Edge Functions under supabase/functions/: AI chat, AI image, news sync, phone signup, and push notifications.
- Supabase SQL migrations under supabase/migrations/.
- Firebase Cloud Messaging integration in the push-notification function.
- An existing Cloudflare Pages static-build script, but no evidence in this repository that Cloudflare is deployed or is the target hosting provider.

The current AI chat function verifies Supabase Auth, reserves quota through a Supabase RPC, then calls the OpenAI-compatible Chat Completions API. Therefore it is not currently a NEXORA-owned model or fully self-hosted runtime.

## 2. Current ownership boundaries

| Capability | Current implementation | Independence status |
|---|---|---|
| Web client | Static PWA in Git repository; GitHub Pages delivery | Source owned; delivery host external |
| Android client | Android project in repository | Source owned; build/release infrastructure external |
| Identity | Supabase Auth | External runtime dependency |
| Database | Supabase-managed PostgreSQL | Data and schema are NEXORA's; database service operations are external |
| Object storage | Supabase Storage | External runtime dependency |
| Server functions | Supabase Edge Functions / Deno | Function source owned; execution platform external |
| Push delivery | Firebase Cloud Messaging | External delivery dependency |
| AI chat inference | External OpenAI-compatible API | Not NEXORA-owned |
| DNS, TLS, connectivity, power | External infrastructure/providers | Cannot be claimed as owned |

This inventory is based on repository source and documentation, not a live production configuration audit. Secrets, actual deployed function versions, bucket policies, runtime traffic, and billing settings were not inspected here.

## 3. Target NEXORA-owned service architecture

Build a portable service layer with explicit boundaries:

1. **NEXORA Gateway** — one public API entry point; TLS termination, request IDs, rate limits, origin policy, request-size limits, and routing.
2. **Identity Adapter** — initially validates the existing identity provider's JWTs; later supports a NEXORA-controlled identity service only after secure account migration and recovery tests.
3. **Core API** — versioned REST contracts for profiles, social graph, posts, messaging, stores, delivery, jobs, promotion, and notifications. Domain modules must not reach directly into one another's database tables.
4. **PostgreSQL** — portable PostgreSQL schema and migration chain. Keep business rules in tested transactions and database constraints where appropriate.
5. **Private Object Service** — S3-compatible API boundary, private-by-default objects, short-lived signed access, malware/type/size validation, retention and deletion rules.
6. **Background Worker** — durable queue, retries with backoff, idempotency keys, dead-letter handling, and observable job state.
7. **Notification Adapters** — in-app notifications as the source of truth; FCM or other transports are replaceable adapters.
8. **Observability and Operations** — structured redacted logs, metrics, health/readiness endpoints, backups, restore drills, audit events, alerting, and incident procedures.

### Deployment portability

- Containerize each service; pin image versions and record software bills of materials.
- Provide reproducible local development with Docker Compose only after service boundaries and health checks are defined.
- Keep configuration in environment variables or mounted secrets; never commit credentials.
- Keep provider-specific integrations behind adapters.
- Use infrastructure-as-code only after the target host and threat model are selected.
- A virtual server rented from a provider gives NEXORA control of the guest OS and software, not ownership of the physical server or data centre.

## 4. Non-negotiable migration safeguards

No production cutover until all applicable gates pass:

- Inventory tables, views, triggers, functions, RLS policies, grants, auth flows, storage buckets, object metadata, edge functions, scheduled jobs, and external callbacks.
- Create encrypted, access-controlled backups and prove restore into an isolated environment.
- Define schema and API compatibility; do not dual-write without reconciliation and idempotency.
- Migrate a synthetic/test dataset first, then compare row counts, checksums, relationships, permissions, and representative user journeys.
- Run security tests for cross-user isolation, privilege escalation, session revocation, upload abuse, rate limits, and secret exposure.
- Run load, latency, failover, backup-restore, and rollback tests.
- Preserve the existing production service as the rollback target until the new system passes an agreed observation period.
- Require explicit owner approval before DNS changes, auth migration, production writes, deletion, or provider shutdown.

## 5. Phased implementation sequence

### Phase A — Discovery and contracts
- Complete live inventory without changing production.
- Document domain APIs, data ownership, data classification, retention, and dependency map.
- Identify every external service and its replacement interface.

### Phase B — Isolated self-hosted foundation
- Create a development-only container stack: gateway, Core API, PostgreSQL, object-store adapter, queue/worker, and observability.
- Use synthetic data only.
- Add health checks, migrations, seed fixtures, automated tests, and one-command teardown.
- Do not connect this stack to production credentials or production data.

### Phase C — First low-risk service extraction
- Select a stateless or read-only capability with low blast radius.
- Run contract tests against both implementations.
- Use shadow reads where safe; compare outputs without exposing test results to users.
- Promote only after measured parity and rollback are proven.

### Phase D — Controlled data and identity migration
- Migrate one bounded domain at a time with backups, reconciliation, staged traffic, and tested rollback.
- Identity migration is a separate high-risk project; never copy password hashes or sessions without a validated supported process.

### Phase E — Provider reduction
- Replace storage, queues, notifications, and managed database operations only when the replacement meets security, reliability, cost, and operational requirements.
- Remove an external dependency only after zero-use evidence and a rollback window.

## 6. Constraints and current execution status

- No server hardware or paid hosting is assumed.
- A real 24/7 self-hosted deployment requires compute, storage, reliable power, cooling, and internet connectivity. A phone-only workflow can review and manage repository changes but is not a safe production server.
- This document does not create or deploy a server, change DNS, modify Supabase/Firebase, or move user data.
- Next engineering task: complete a read-only inventory of the live Supabase schema and policies, deployed function configuration, storage buckets, and auth settings; compare it with repository migrations and source. Keep all findings non-secret and redact identifiers where appropriate.

## 7. Definition of done

A phase is complete only when its artifacts are committed, automated checks pass, security review is recorded, backup/restore and rollback evidence exists where relevant, and required real-device/user acceptance tests pass. Documentation or code generation alone is not proof of production readiness.
