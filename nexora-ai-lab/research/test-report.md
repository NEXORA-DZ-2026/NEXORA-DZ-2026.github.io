# Prototype test report — 2026-12-31

## First prototype suite

- Runtime recorded in the initial test run: Node.js v22.16.0.
- Command: `node --test prototype/goal-contract.test.js`
- Recorded result: **8 tests passed, 0 failed**.
- Coverage: valid verified evidence; missing evidence; wrong object scope; stale evidence; violated user constraint; forbidden action; safe hold with event record; stale contract/state rejection.

## Selective revalidation suite

- Original suite: 8 tests were added in the prior iteration.
- Current suite: 12 test cases, including adversarial checks for:
  - stable fingerprints regardless of object key order;
  - rejection of undefined, non-finite, and cyclic fingerprint values;
  - selective invalidation when dependency declarations are complete;
  - fail-closed invalidation when dependency declarations are missing/incomplete;
  - invalidation of unknown dependency references;
  - invalidation when required evidence is removed;
  - full review when the goal outcome changes;
  - duplicate artifact IDs and invalid dependency shapes;
  - contract identity/version validation;
  - proof-chain integrity and detection of modified, reordered, or malformed events.

**Execution status:** The updated 12-test suite has been committed but has **not yet been executed in a verified runtime**. The GitHub Actions workflow-run lookup returned no runs for the latest commit. Therefore no pass/fail claim is made for the updated suite. The workflow is configured to run both test files with Node.js 22.

## Limits

These are prototype-level tests only. They do not establish production readiness, security certification, model quality, patent novelty, or end-to-end integration with NEXORA. The code has not been connected to Supabase, user accounts, payments, delivery orders, or a language model.

The proof chain is hash-linked and tamper-evident only relative to a trusted external anchor; by itself it is not an immutable or attacker-proof ledger.
