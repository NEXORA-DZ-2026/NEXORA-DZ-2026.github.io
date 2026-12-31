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
