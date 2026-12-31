# Initial prior-art scan — 2026-12-31

This is a preliminary landscape scan, not a legal opinion, exhaustive search, freedom-to-operate analysis, or patentability conclusion.

## Areas already disclosed

1. **AI-generated task plans and workflow execution.** US20260277667A1 describes receiving function descriptions, generating an execution plan for a user request, and causing workflows to execute that plan.
2. **Multi-agent orchestration with validation and execution chains.** US20260320525A1 describes task decomposition, selecting agents, validating task order, and recording completion/audit information.
3. **Workflow orchestration with adaptive multi-pass agents.** US20260127463A1 describes agents retrieving portions of requested data and dynamically adjusting workflow order.
4. **Verification and dynamic agent registry management.** US20260340407A1 describes workflow generation, verification, telemetry, agent capability information, and reassignment.
5. **Dynamic orchestration of multi-agent workflows.** US20260349805A1 describes selecting agents and dynamically determining later tasks based on earlier task performance.

## Implication

A generic assistant that decomposes requests, calls tools, checks results, retries, or logs actions is not a defensible novelty claim by itself.

## Narrow research question

Can we demonstrate a materially different, measurable method for preserving a user's *outcome constraints* across multiple stateful services, where:

- every proposed transition is checked against a versioned goal contract;
- evidence is typed, scoped to the exact object and transition, and checked for freshness and provenance;
- conflicting or insufficient evidence causes a safe hold rather than a guessed success;
- a constraint change invalidates only the dependent parts of the plan and evidence, not the entire workflow;
- a compact proof record explains exactly which contract version, evidence, policy, and transition authorized each state change?

These elements are research questions, not assertions that no one has disclosed them. Search each element independently and in combination before making any novelty claim.

## Sources reviewed

- Google Patents: https://patents.google.com/patent/US20260277667A1/en
- Google Patents: https://patents.google.com/patent/US20260320525A1/en
- Google Patents: https://patents.google.com/patent/US20260127463A1/en
- Google Patents: https://patents.google.com/patent/US20260340407A1/en
- Google Patents: https://patents.google.com/patent/US20260349805A1/en

## Next research work

- Search WIPO PATENTSCOPE, Espacenet, Google Patents, and scholarly indexes using synonyms for evidence-gated state transitions, goal contracts, provenance-aware workflow execution, constraint propagation, and partial plan invalidation.
- Read independent claims and prosecution/legal status, not only abstracts.
- Build a benchmark where baseline agents sometimes falsely report completion.
- Publish a reproducible technical report only after the contribution is clearly distinguished.


## Additional disclosures found in the next scan

The following disclosures make the original broad hypothesis even less suitable as a novelty claim:

- **WO2026251712A2** describes AI decision-flow verification plans, operational state transitions, evidence packages, public commitments, and human-in-the-loop/policy responses. This is close to evidence-governed AI decision transitions.
- **CN123334445A** describes evidence-state closure for natural-language data analytics, evidence coverage, consistency/conflict checks, and execution gating.
- **WO2026150283A2** describes governed execution across heterogeneous nodes, provenance-bound structured state, authorization checks, and restricted execution on trust-condition failures.
- **US20260244749A1** describes approval-bound AI OS automation with pre/post state artifacts, hashes, authorization, and tamper-evident provenance.
- **US12763972B1** describes policy-governed AI workflows, policy snapshots, state transitions, and independently verifiable evidence bundles.

Sources:
- https://patents.google.com/patent/WO2026251712A2/en
- https://eureka.patsnap.com/patent/CN123334445A
- https://patents.google.com/patent/WO2026150283A2/en
- https://patents.justia.com/patent/20260244749
- https://patents.google.com/patent/US12763972B1/en

## Revised research boundary

Do not claim novelty for evidence-gated completion, human approval, provenance/hash chains, policy snapshots, or generic orchestration in isolation. Each is already disclosed in nearby prior art.

The prototype now explores **selective revalidation after a versioned goal-contract change**: invalidate only cached artifacts whose declared dependencies intersect changed contract elements, while forcing a full review when the outcome or allowed action set changes. This is still a hypothesis, not a novelty conclusion. Dependency-based invalidation is itself a mature computing technique and must be searched independently, including combinations with workflow evidence, AI agents, and mutable user goals.

A meaningful experimental claim would need to show, against baselines, that selective revalidation reduces redundant work while never retaining an artifact that depends on a changed constraint. Dependency declarations must be complete; otherwise the planner can retain stale artifacts. The prototype explicitly surfaces this limitation.

## Model-selection note

For a future local-model adapter, prioritize exact model-card and weight licenses over aggregator summaries. Qwen3 and some Mistral releases are reported under Apache 2.0, but the exact checkpoint and its license must be verified before distribution or commercial use. Do not assume every model in a family has the same terms. No model is selected or downloaded in this phase.
