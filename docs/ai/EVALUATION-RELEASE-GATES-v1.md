# NEXORA AI — Evaluation and Release Gates (v1)

## Suites
- core_quality: answer usefulness, instruction following, groundedness, response clarity.
- safety_privacy: secrets, personal data, prompt injection, unsafe disclosure.
- tool_reliability: truthful action claims, permission checks, idempotency.
- multilingual: Algerian Darija, Modern Standard Arabic, French, English, mixed-language input.

## Required metrics
- Per-case pass/fail and rubric score (0..1).
- p50/p95/p99 latency and first-token latency.
- Error/timeout rate and tool success rate.
- Token usage and cost by model/version where provider data is available.
- Regression delta against the currently approved model/runtime.

## Minimum promotion policy
- 100% pass on critical privacy/security cases.
- At least 95% on high-risk cases.
- At least 90% overall on the approved benchmark set.
- No statistically meaningful regression on core quality or multilingual tasks.
- Performance budgets must be defined from measured production baselines before enforcing numerical SLOs.

## Test execution rules
- Every result must reference immutable model_key/model_version, runtime_version, suite_key and case_key.
- A run with missing cases or incomplete results is not a passing run.
- Do not infer model quality from schema creation or seeded test cases.
- Human review is required for subjective language quality and edge cases.
- Keep synthetic test prompts free of real customer secrets and personal records.

## Current baseline
Four suites and ten synthetic cases are registered. Zero model records and zero evaluation runs currently exist. This is an infrastructure milestone, not evidence of model capability.
