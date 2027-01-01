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


## 8. Mandatory design direction: NEXORA-designed server platform

The target is not to rename third-party servers. NEXORA will design, specify, implement, test, and own the server-side software platform and its operational control plane. The platform must be deployable on hardware we control and portable to independently selected infrastructure. Existing providers remain temporary compatibility dependencies until replacements pass migration gates.

### 8.1 What "our own servers" means

- NEXORA owns the source code, API protocols, service orchestration, configuration templates, database schemas/migrations, security policies, deployment automation, monitoring rules, and recovery procedures.
- NEXORA-designed services must not require a single cloud vendor's proprietary runtime or database API.
- Use mature, audited foundations for operating systems, cryptographic libraries, TLS, PostgreSQL, and container isolation. Do not invent cryptographic algorithms, authentication primitives, or a new kernel merely to claim originality.
- Physical hardware ownership is a separate later decision. Until NEXORA operates hardware in a controlled facility, rented compute remains provider-owned hardware even when the software stack is ours.
- Every service must have a documented replacement path and exportable data format.

### 8.2 NEXORA Secure Core — defense in depth

Security objective: make compromise difficult, limit the blast radius, detect intrusion quickly, and recover safely. Absolute "unhackable" security cannot be honestly guaranteed; security must be continuously tested and improved.

Required controls:
1. **Zero-trust identity:** authenticate every service-to-service call; short-lived credentials; mutual TLS internally; workload identity; no shared permanent admin tokens.
2. **Least privilege:** deny by default; separate human, service, deployment, database, and emergency roles; just-in-time privileged access; mandatory MFA for privileged operators.
3. **Network isolation:** public edge separated from private application, database, storage, and management networks; no public database ports; strict egress allowlists; admin plane reachable only through a hardened access gateway.
4. **Data protection:** TLS in transit; strong encryption at rest; keys held separately from data; key rotation and revocation; sensitive fields minimized; secrets never stored in source code or ordinary logs.
5. **Application security:** secure-by-default API contracts; strict input validation; output encoding; CSRF protections where applicable; rate and abuse limits; replay protection; idempotency; safe file type/size scanning; authorization checked server-side on every object.
6. **Database security:** private network only; separate migration/runtime roles; row-level and domain-level authorization; audited privileged functions; parameterized queries; encrypted backups; tested point-in-time recovery.
7. **Build and supply chain:** protected branches; reviewed changes; pinned dependencies and container digests; automated secret, dependency, SAST and image scans; signed release artifacts; reproducible builds where practical; software bill of materials.
8. **Runtime hardening:** minimal immutable images; non-root services; read-only filesystems where possible; seccomp/capability restrictions; timely security patches; isolated workloads; resource quotas.
9. **Detection and response:** tamper-evident audit logs; security alerts; anomaly detection; documented incident playbooks; credential revocation; forensic preservation; recovery exercises.
10. **Resilience:** encrypted offline/immutable backups; independent backup credentials; regular restore drills; multi-zone or geographically separate recovery only when resources permit; DDoS and upstream network risks explicitly documented.

### 8.3 NEXORA service families to design and own

- NEXORA Edge Gateway and API Router.
- NEXORA Identity and Session Authority (introduced only after a safe identity migration plan).
- NEXORA Core Domain Services for social, messaging, stores, delivery, jobs, and promotion.
- NEXORA Data Engine built on portable PostgreSQL, with owned migration and backup tooling.
- NEXORA Object Vault with private access, signed links, lifecycle and integrity checks.
- NEXORA Event Bus and Job Scheduler with durable delivery and idempotent consumers.
- NEXORA Notification Hub with in-app delivery as the canonical record and replaceable push adapters.
- NEXORA Security Operations Plane for audit, policy, secrets integration, monitoring, incident response, and recovery.
- NEXORA AI Gateway as a provider-neutral interface; NEXORA-owned inference is a separate future program and must not be claimed until models and serving infrastructure are actually owned and tested.

These are product/service designs and ownership boundaries, not claims that these services already exist.

### 8.4 Security acceptance gates

No service is production-eligible until:
- threat model and data-flow diagram are reviewed;
- authentication, authorization, tenant isolation, and abuse cases have automated negative tests;
- dependency, secret, static-code, container, and infrastructure scans are clean or have formally accepted, time-bounded exceptions;
- independent penetration testing is completed for internet-facing critical services before broad launch and after major security changes;
- backup restoration, credential rotation, incident containment, and rollback are demonstrated;
- load, failover, and resource-exhaustion tests pass;
- all critical/high findings are fixed and retested; medium findings have owners and deadlines;
- security logs and alerts are verified without leaking secrets or personal data.

### 8.5 Explicit exclusions

- Never promise that a server or application is "impossible to hack".
- Never build custom cryptography or replace mature security primitives with home-made algorithms.
- Never expose database, storage administration, or orchestration control ports directly to the public internet.
- Never migrate or disable Supabase, Firebase, GitHub Pages, or any active production dependency until its replacement has passed the full acceptance gates and the owner approves cutover.
- Never interpret a successful CI run as proof of penetration resistance, production resilience, or real-device acceptance.
