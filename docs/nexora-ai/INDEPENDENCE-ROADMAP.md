# NEXORA — Independence and Global Technology Roadmap

**Status:** planning baseline; not a production deployment  
**Branch:** `ai/nexora-ai-foundation`  
**Last reviewed:** 2026-12-31

## North-star objective

Build NEXORA as a global technology company that owns its product code, user experience, core services, data governance, AI orchestration, model development process, deployment decisions, and operational control. The long-term objective is to develop original NEXORA models and run them on infrastructure controlled by NEXORA.

This is not achieved by changing a logo or proxying another provider. Every independence claim must be backed by an inventory, a test, and evidence.

## What “ours” means

NEXORA must own or control:

- Product source code, UI, APIs, schemas, business rules, and release process.
- User identity, authorization, account lifecycle, and privacy policy.
- Data models, storage policies, backups, retention, export, and deletion workflows.
- AI gateway, model registry, safety policy, evaluation datasets, training pipeline, and model versions.
- Inference workers, deployment configuration, monitoring, and incident response.
- Official product domains, app signing/release assets, documentation, and customer support channels.

### Honest boundary

Absolute independence from every outside entity is not technically realistic for a global internet service. Commodity processors, memory, power, telecom networks, internet routing, domain registration, certificate trust, and some foundational software originate outside NEXORA. The practical target is **operational and strategic independence**: no third-party AI API or platform controls core product behavior; NEXORA can deploy, operate, secure, migrate, and recover its systems; external infrastructure suppliers are replaceable and do not own NEXORA data or product logic.

Do not describe rented infrastructure as physically owned hardware. Do not describe an open-weight model as trained by NEXORA. Do not claim a service is independent until its dependencies are documented and tested.

## Dependency policy

Every dependency must be recorded with:

- Name, purpose, owner, version, license/contract, and data it can access.
- Whether it is required at runtime, build-time only, or optional.
- Exit/replacement plan and tested migration path.
- Security update process and failure impact.

Prohibited without explicit owner approval:

- Sending user prompts, media, private platform data, or NEXORA assets to a new AI provider.
- Paid hosting, GPU instances, subscriptions, or other recurring charges.
- Silent fallback to an external AI provider.
- Public exposure of private model endpoints, service-role keys, or credentials.
- Disabling current production services before a replacement passes acceptance tests.

Open-source components may be used as replaceable building blocks only after license and security review. “Open source” does not mean “created by NEXORA.”

## Target architecture

1. **NEXORA client layer:** web/PWA and mobile clients use official NEXORA-controlled domains and APIs.
2. **NEXORA edge/API layer:** authentication, authorization, quotas, abuse controls, routing, audit events, and versioned contracts.
3. **NEXORA application services:** social, messaging, delivery, stores, jobs, media, notifications, and AI orchestration.
4. **NEXORA data layer:** primary database, object storage, backups, encryption/key management, retention, and recovery.
5. **NEXORA compute layer:** private workers for chat, image, video, and voice; separate queues and resource limits per modality.
6. **NEXORA AI research layer:** licensed datasets, Arabic/Darija/French/English evaluations, training and fine-tuning pipelines, model cards, and reproducible artifacts.
7. **NEXORA operations layer:** deployment, monitoring, incident response, vulnerability management, restore drills, and cost controls.

Heavy model inference must not be placed inside short-lived edge request handlers. Edge/API services should authorize and queue work; dedicated workers perform model inference.

## Phased roadmap and exit criteria

### Phase A — Establish ownership and visibility
- Maintain a live inventory of repositories, production services, domains, data stores, secrets, and external dependencies.
- Identify every external API used by the current product.
- Define data classification, retention, export, deletion, and backup rules.
- Keep the current production experience stable.

**Exit:** every production dependency has an owner, purpose, data-access classification, and replacement plan.

### Phase B — Secure NEXORA application foundation
- Complete authentication and server-side role checks.
- Review database access policies and storage permissions.
- Add automated tests for critical business flows and authorization boundaries.
- Establish backups and a tested restore procedure.
- Introduce versioned internal APIs and structured audit events.

**Exit:** security tests pass; backup restore is demonstrated; critical user journeys have repeatable tests.

### Phase C — Private chat inference
- Compare replaceable model baselines using license, artifact size, RAM/VRAM, context limits, language quality, and measured latency.
- Start with a small local test environment only when suitable hardware is available and approved.
- Evaluate Arabic, Algerian Darija, French, and English with a fixed test set.
- Run security, privacy, concurrency, and failure tests.
- Keep the existing production chat unchanged until the private runtime passes and a migration is explicitly approved.

**Exit:** inference runs on an approved NEXORA-controlled host; no external AI API is called; tests and quality report are reproducible.

### Phase D — Private image generation and editing
- Evaluate model license and hardware separately from chat.
- Build isolated workers, queues, content checks, storage, and quotas.
- Keep ordinary-user image access under independent daily quotas.
- Verify data does not leave the approved environment.

**Exit:** generation and editing pass quality, privacy, authorization, load, and recovery tests.

### Phase E — Private video and voice
- Develop video and voice as separate compute-intensive services.
- Enforce video generation as owner-only on the server before queueing or allocating compute.
- Add job cancellation, limits, output scanning, and storage lifecycle.
- Do not promise real-time or high-resolution output before measured capacity supports it.

**Exit:** owner-only policy and generation pipeline pass end-to-end tests on approved infrastructure.

### Phase F — Original NEXORA models
- Build lawful, consented, documented training/evaluation datasets.
- Establish data provenance, deduplication, privacy filtering, and benchmark governance.
- Progress from adaptation/fine-tuning to original pretraining only when compute, data, expertise, and budget are sufficient.
- Version datasets, code, weights, tokenizer, evaluations, and release artifacts.

**Exit:** NEXORA can reproduce a model release from documented inputs and training code, and can demonstrate ownership of the resulting model artifacts and rights.

### Phase G — Global operation
- Establish official NEXORA domains and first-party service subdomains.
- Design multi-region deployment, disaster recovery, localization, accessibility, and regional compliance.
- Build customer support, abuse response, transparency, and service-status processes.
- Test scaling and failover before claiming global readiness.

**Exit:** regional launch criteria, compliance reviews, recovery objectives, and service-level measurements are met.

## Current verified position (2026-12-31)

- Existing production chat and image Edge Functions still call OpenAI; they have not been replaced.
- A separate AI runtime gateway foundation exists on the development branch, but is not deployed or connected to the app.
- The model registry currently has zero enabled models.
- No dedicated private inference host is configured.
- The private chat adapter source exists but cannot run until an approved host and model are available.
- The adapter now requires a pinned 64-character model SHA-256 and a runtime health attestation proving the exact artifact is loaded and verified; missing or mismatched evidence keeps readiness false. This is a code-level gate only—the actual inference server has not yet implemented or passed it.
- Image, video, and voice adapters for the private gateway are not complete.
- Video source synchronization is not video generation.
- Therefore, NEXORA has begun its independence foundation but is **not yet independent at the AI inference layer**.

## Immediate next work (no-cost, no-production-change)

1. Map current external dependencies and mark which ones touch user data.
2. Define a hardware-neutral inference worker contract and health-check protocol.
3. Prepare a model evaluation matrix; do not download or deploy weights yet.
4. Require artifact-pinned readiness: `NEXORA_MODEL_SHA256` must match the loaded model artifact reported by the private runtime before the worker can become ready.
4. Add automated checks for dependency allowlists and forbidden external fallback.
5. Keep all changes on the development branch until reviewed and explicitly approved.

## Release gate

No capability is marked `enabled`, no external production route is changed, and no paid resource is provisioned until all of the following are true:

- The model artifact, license, provenance, checksum, and hardware profile are verified.
- The runtime is hosted in an environment approved by the owner.
- Authentication, authorization, privacy, safety, quality, load, and recovery tests pass.
- A rollback plan exists and the current production path remains recoverable.
- The owner explicitly approves the exact deployment and any associated cost.
