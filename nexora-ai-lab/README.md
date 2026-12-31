# NEXORA AI Lab

An isolated, no-subscription research and prototype workspace. This branch does not alter the production NEXORA application.

## North star

Build a locally runnable, model-independent intelligence layer that turns a user's goal into a verifiable outcome while preserving user constraints, permissions, and evidence.

## First research hypothesis: Outcome Integrity Kernel (OIK)

The initial technical hypothesis is that an AI planner should never be the authority that declares a real-world task complete. Instead, it proposes state changes; a deterministic kernel checks each proposed transition against a user-approved goal contract, required evidence, allowed actions, and safety invariants. The kernel records why a transition was accepted or rejected.

This is a research hypothesis, **not a claim of novelty or patentability**. Agent planning, workflow orchestration, verification, dynamic registries, and audit logs already appear in prior art. A proper novelty assessment requires claim-level patent analysis and technical experiments.

## Components

- **Goal Contract** — outcome, constraints, permitted actions, evidence requirements, and stop conditions.
- **Transition Gate** — deterministic validation before any state change.
- **Evidence Ledger** — append-only event record with explicit evidence references.
- **Model Adapter (future)** — optional local open-weight model; the kernel must remain usable without one.
- **Human Approval Gate (future)** — explicit consent before consequential actions.

## Prototype

See `prototype/`. It uses only built-in Node.js modules and can be tested offline from the repository root:

```bash
node --test nexora-ai-lab/prototype/*.test.js
```

Selective revalidation is deliberately fail-closed: after a contract change, an artifact is retained only when it declares a complete dependency map and none of those dependencies changed. Missing or unverifiable dependency declarations cause invalidation. This is a safety policy for the prototype, not proof that a dependency map is objectively complete.

## Non-negotiable constraints

1. No paid APIs, subscriptions, or paid model hosting.
2. Check the license of each model and its weights separately before any commercial use.
3. No production database or live customer data in experiments.
4. No autonomous payments, account changes, or irreversible actions.
5. Never store secrets in this repository.
6. Do not merge this lab into production until reviewed and explicitly approved.

## Research gates

- Map claims and disclosures in relevant patents and papers.
- Define the exact technical contribution and compare it claim-by-claim.
- Benchmark against a simple baseline and existing workflow-verification systems.
- Test false completion, missing evidence, conflicting evidence, retries, and permission boundaries.
- Only then decide whether to continue toward a patent search or public competition submission.

## Owner tools — prototype phase

- **Owner Audit Engine** (`prototype/owner-audit.js`): evidence-driven report aggregation. It never marks a check Passed without execution evidence and explicit acceptance confirmation. Unexecuted checks remain Not tested; blocked checks remain Blocked. Reports are read-only and do not perform repairs.
- **Video Storyboard Planner** (`prototype/video-storyboard.js`): builds an editable, traceable Arabic-first scene plan from an approved feature inventory, from app launch and demo sign-in through verified sections and safe sign-out. Unverified features are omitted by default or explicitly labelled as planned.
- These are local deterministic prototypes only. They do not yet drive a browser, inspect the live app, capture screens, synthesize narration, render video, or export files. Those require later implementation and controlled end-to-end tests.
- Test them with `node --test nexora-ai-lab/prototype/*.test.js`.
