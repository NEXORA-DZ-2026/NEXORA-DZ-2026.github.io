# NEXORA — Initial External Dependency Audit

**Reviewed:** 2026-12-31  
**Scope:** AI runtime source and repository deployment structure on `ai/nexora-ai-foundation`  
**Purpose:** identify concrete external runtime dependencies before replacing them. This is a source-level audit, not a full network capture or production penetration test.

## Executive finding

NEXORA currently owns substantial application code, but its AI inference is not independent. The current chat and image functions call OpenAI directly. The web application is hosted through GitHub Pages, and the backend currently relies on Supabase services. These are confirmed dependencies, not assumptions.

The private NEXORA AI gateway is present in the development branch but is not deployed, has no enabled model, and has no configured private inference worker. It must not be described as an active replacement.

## Confirmed dependency register

| Component | Current dependency | Evidence in source | Independence status | Replacement direction |
|---|---|---|---|---|
| Chat inference | OpenAI Chat Completions API | `nexora-ai-chat/index.ts` reads `OPENAI_API_KEY` and calls `https://api.openai.com/v1/chat/completions` | External runtime dependency | NEXORA gateway + private inference worker + approved model artifact |
| Image generation/editing | OpenAI Images API | `nexora-ai-image/index.ts` reads `OPENAI_API_KEY` and calls `/v1/images/generations` and `/v1/images/edits` | External runtime dependency | Separate private image worker, evaluation and storage pipeline |
| Authentication | Supabase Auth | AI functions validate user tokens through `SUPABASE_URL/auth/v1/user` | Managed backend dependency | NEXORA-controlled identity service or a fully controlled deployment of a suitable identity stack |
| Database/API | Supabase PostgREST and RPC | Functions call `/rest/v1` and quota RPCs; runtime registry and owner checks use protected tables | Managed backend dependency | NEXORA-managed database/API with tested migrations, RLS-equivalent authorization and backups |
| AI metadata/jobs | Supabase database | `nexora_ai_model_registry`, `nexora_ai_generation_jobs` | Managed data dependency | Migrate schema and records to NEXORA-controlled database when replacement is ready |
| Web/PWA hosting | GitHub Pages | Repository includes Pages site and current AI functions set CORS origin to `https://nexora-dz-2026.github.io` | External hosting/domain dependency | NEXORA-owned domain and hosting under operational control |
| Source control/CI | GitHub | Repository and GitHub Actions workflows | External development-platform dependency | Keep mirrored, reproducible source and release artifacts; later evaluate self-hosted forge/CI if justified |
| Android build | GitHub Actions/Gradle ecosystem | Android and workflow files in repository | External build automation plus upstream build dependencies | Reproducible builds; signed artifacts and build provenance; self-hosted build runner later if needed |
| Runtime gateway | NEXORA source code + Supabase services | `nexora-ai-runtime/index.ts` | Not deployed; not an active independent runtime | Do not activate until private worker and tests are ready |

## Important implementation observations

1. The production chat function has a fixed OpenAI endpoint and model selected by server environment.
2. The production image function has fixed OpenAI image generation/edit endpoints and model.
3. The new private gateway has no external-provider fallback, which is the correct fail-closed behavior.
4. The gateway still uses Supabase Auth, PostgREST, the protected owner record, and the quota RPC. Therefore it is private-model-ready in design, but not fully independent of the managed backend.
5. The gateway expects a private HTTPS inference endpoint and token, neither is configured. No enabled model exists in the registry.
6. GitHub Pages hosting means the official web client currently depends on GitHub's hosting platform and its domain. This is not the final owned-domain architecture.
7. This audit does not prove every third-party dependency in the 1.3 MB application bundle, all browser network calls, all Supabase functions, or all production traffic. A complete inventory needs a repository-wide source scan and runtime network capture.

## Replacement order

### Priority 1 — AI inference
- Build and test a NEXORA-controlled chat worker.
- Select a model only after license, artifact checksum, hardware, and Arabic/Darija evaluation.
- Do not enable the model registry until a real worker and artifact are verified.
- Build image generation/editing as a separate project; do not assume chat hardware is sufficient.
- Keep the current production OpenAI-backed paths unchanged until an approved migration.

### Priority 2 — Backend control
- Inventory all Supabase tables, functions, triggers, storage buckets, auth settings, quotas, and RLS policies.
- Define a portable database schema and migration sequence.
- Establish independent backups and prove restore.
- Design NEXORA-controlled identity, API, storage, and job queue services.
- Migrate one service at a time with rollback.

### Priority 3 — Web identity and hosting
- Acquire/confirm an official NEXORA domain only with owner approval and known cost.
- Prepare hosting migration and DNS plan; do not change current links until a working replacement exists.
- Remove hard-coded old Pages origins only when a tested environment/configuration system is ready.

### Priority 4 — Development supply chain
- Produce a software bill of materials (SBOM) for web and Android builds.
- Pin dependencies and verify licenses/security advisories.
- Reproduce Android and web builds from a clean environment.
- Keep source mirrored and exportable; evaluate self-hosted CI only after operational capacity exists.

## Verification gaps

The following are not yet verified and must not be claimed:
- Complete list of external network destinations used by the browser app.
- Complete inventory of all Supabase Edge Functions and database extensions.
- Full storage bucket access-policy review.
- Reproducible Android release build and signing custody review.
- Private inference worker deployment and model evaluation.
- Production network trace proving absence of hidden third-party calls.

## Immediate acceptance criteria

- Every external endpoint is classified as essential, replaceable, or prohibited.
- Every service has an owner, data-access classification, and exit plan.
- No new provider receives NEXORA data without explicit approval.
- Private AI gateway has no silent external fallback.
- Current production services remain available until replacements pass tests.
- No paid service or hardware is provisioned without explicit cost approval.
