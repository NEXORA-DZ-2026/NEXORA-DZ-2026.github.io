# NEXORA — New Year 2027 Release Readiness Gate

**Prepared:** 2026-12-31  
**Branch:** `ai/nexora-ai-foundation`  
**Purpose:** a truthful gate for a controlled test release; not authorization to publish or cut over production.

## Verified in this development branch
- GitHub Actions NEXORA validation completed successfully for commit `3d24252e7d3fc50082d747b49fbad45dbd391cfe`.
- GitHub Actions NEXORA AI runtime policy tests completed successfully for the same commit.
- The AI workflow ran gateway policy tests, private chat worker tests, NEXORA core API contract tests, external AI endpoint guard, external-origin inventory, and deployment portability checks.
- A provider-neutral NEXORA Core API contract and validation tests now exist under `services/nexora-core/contracts/`.
- Private chat worker tests were expanded to cover invalid paths/methods, malformed JSON, empty content, and concurrency limit behavior.
- Changes remain on the development branch. No merge to `main` or production cutover is part of this work.

## Additional verified security work\n- The AI gateway now reads request bodies with a streaming 8 KB cap; it rejects oversized bodies before buffering the full request.\n- Input-size validation measures UTF-8 bytes, including multibyte Arabic text.\n- The private chat worker no longer exposes its internal model key through the readiness endpoint and validates resource-limit configuration at startup.\n- CI caught a mismatch between the worker minimum body-size setting and one test fixture; the fixture was corrected, then the full workflow passed.\n- Final verified test totals on commit `3d24252e7d3fc50082d747b49fbad45dbd391cfe`: gateway policy 9/9, private worker 10/10, core API contract 5/5, deployment portability 10/10, plus the frontend validation workflow.\n\n## Explicitly not verified / not ready to claim
- No private model weights or dedicated inference host are provisioned.
- The new private gateway is not deployed or connected to the production app.
- Existing production chat and image generation still depend on OpenAI.
- The current app still depends on Supabase for authentication, database, functions, and storage.
- The current web origin still depends on GitHub Pages.
- No full browser network capture, penetration test, disaster-recovery restore drill, Android release build, or end-to-end production user journey was completed in this gate.
- The core API contract tests now run without downloading an external assertion library; production adapters are still not wired.
- No claim of complete platform independence or global-scale readiness is justified.

## Safe release sequence
1. Keep the current production system available and unchanged.
2. Finish manual smoke tests on a separate test environment using non-sensitive test accounts and test data.
3. Review every changed file and verify deployment configuration and secrets handling.
4. Obtain explicit owner approval before any merge, production deployment, DNS change, data migration, or external service activation.
5. Publish only a clearly labelled controlled beta if the required user journeys, authorization boundaries, rollback, and support path are demonstrated.

## Release decision
**Engineering branch CI:** PASS for the final verified commit and both workflows.  
**Independent AI runtime:** NOT READY.  
**Full independence announcement:** NOT READY.  
**Public production launch approval:** NOT GRANTED by this document.

A passing CI run proves only the checks executed by that workflow. It does not prove the entire application is defect-free or independently operated.
