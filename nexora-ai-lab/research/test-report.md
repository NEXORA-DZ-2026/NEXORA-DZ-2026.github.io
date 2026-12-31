# Prototype test report — 2026-12-31

## First prototype suite

- Runtime recorded in the initial test run: Node.js v22.16.0.
- Command: `node --test prototype/goal-contract.test.js`
- Recorded result: **8 tests passed, 0 failed**.
- Coverage: valid verified evidence; missing evidence; wrong object scope; stale evidence; violated user constraint; forbidden action; safe hold with event record; stale contract/state rejection.

## Second suite added

A further 8 tests now cover:
- stable fingerprints regardless of object key order;
- selective invalidation for changed goal-contract dependencies;
- invalidation when required evidence is removed;
- full review when the goal outcome changes;
- duplicate artifact IDs;
- contract identity/version checks;
- integrity verification of an append-only proof chain;
- detection of tampered and reordered events.

**Execution status:** The second suite has been committed, but no GitHub Actions run was returned by the workflow-run check at the time this report was updated. Therefore its tests are not yet claimed as passed. The workflow is configured to run both test files using Node.js 22.

## Limits

These are prototype-level tests only. They do not establish production readiness, security certification, model quality, patent novelty, or end-to-end integration with NEXORA. The code has not been connected to Supabase, user accounts, payments, delivery orders, or a language model.
