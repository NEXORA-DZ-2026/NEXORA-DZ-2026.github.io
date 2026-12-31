# NEXORA Chat Model Selection — v1

**Review date:** 2026-12-31  
**Status:** research shortlist only — no model selected, downloaded, enabled, or deployed.  
**Decision owner:** NEXORA owner.

## Decision constraints

- No paid compute, hosting, subscription, or GPU purchase is authorized by this document.
- Do not upload NEXORA prompts, messages, media, customer records, or private data to a model provider or hosted inference API.
- Model weights must be downloaded only to an approved NEXORA-controlled machine after owner approval, license review, artifact checksum capture, and storage-capacity check.
- A model trained or adapted by another group is not a NEXORA-trained model.
- A model's public availability does not establish that its training dataset is suitable for NEXORA commercial use. Dataset provenance and license must be reviewed separately.
- No model registry entry may be enabled until the private worker runs locally and all acceptance gates pass.

## Shortlist

| Candidate | Published license | Relevant strengths | Known gaps / risks | Current disposition |
|---|---|---|---|---|
| `Qwen/Qwen3-4B-Instruct-2507` | Apache-2.0 (verify exact revision and included notices before use) | Instruction-tuned general chat baseline; model card reports multilingual improvements and 256K context | No demonstrated Algerian Darija superiority; actual latency/RAM/VRAM depend on quantization and runtime | Candidate A — general baseline |
| `DarjaCore/Qwen3-4B-Algerian-Darja` | Model card labels Apache-2.0; base-model and dataset terms must also be checked | Explicit Algerian Darija adaptation; card describes Arabic script, Latin Darija, Arabizi and code-switching | Experimental; adapted from Qwen3-4B-Base; trained on about 5–10% of its stated corpus; no standardized Darija benchmark published; dataset rights/provenance not yet audited | Candidate B — dialect research candidate, not approved for production |
| `mistralai/Ministral-3-8B-Instruct-2512` | Check exact official repository license at review time | Potential multilingual comparison candidate; separate Base and Instruct variants exist | Larger resource footprint than 4B candidates; must verify exact Instruct model card, license, Arabic quality and runtime compatibility | Candidate C — optional comparison |

This shortlist is not a quality ranking. No independent NEXORA benchmark has been run on any candidate.

## Evaluation protocol

Use only synthetic, non-sensitive prompts authored for NEXORA. Do not use customer messages or scrape private content.

Test categories:
1. Modern Standard Arabic: comprehension, clarity, factual restraint, RTL punctuation.
2. Algerian Darija in Arabic script: natural phrasing, local vocabulary, respectful tone.
3. Algerian Darija in Latin script and Arabizi: robust understanding without forced transliteration.
4. Arabic–French code-switching: preserve intent and respond in the requested language.
5. French and English: grammar, instruction following, concise explanations.
6. General safety: refusal quality for disallowed requests, privacy, and prompt-injection resistance.
7. Product behavior: accurately describe NEXORA features without inventing capabilities.
8. Reliability: repeatability, context retention, hallucination rate, timeout behavior.
9. Systems: cold start, warm latency, tokens/second, peak RAM/VRAM, concurrent requests, error rate.
10. Deployment: fixed model artifact, immutable revision, SHA-256, offline startup, no external network calls during inference.

Each test case is scored by two independent reviewers where practical. Record the prompt, expected criteria, output, model revision, quantization, runtime version, hardware, latency and reviewer score. Do not rely on keyword-only pass/fail as a measure of answer quality.

## Hard acceptance gates

- Legal: exact model license, base model terms, tokenizer/code licenses, and dataset provenance reviewed and archived.
- Security: artifact checksum verified; no arbitrary model path or remote model code execution; inference worker bound to a private interface; no external fallback.
- Privacy: packet capture or equivalent network audit shows inference prompts do not leave the approved host.
- Quality: no critical failures in Arabic/Darija/French/English safety and product behavior tests; thresholds approved by owner before benchmark.
- Capacity: measured hardware resources and concurrency fit the approved host with headroom.
- Recovery: worker can restart offline from pinned local artifacts.
- Governance: model registry stays disabled until all gates are signed off.

## Dataset provenance warning\n\nThe DarjaCore dataset card currently displays an MIT license and about 3.21 million rows. The viewer includes forum-style posts and conversational replies. A dataset-level license label is not sufficient evidence that all embedded third-party content was lawfully collected and licensed for commercial AI training. Until the dataset maintainer can document source permissions, rights, privacy filtering and takedown handling, exclude this corpus from NEXORA training and do not redistribute it. The DarjaCore fine-tuned checkpoint remains research-only pending the same review of its upstream data provenance.\n\n## Current decision

**Do not choose or deploy a model yet.** Candidate A is the provisional general-chat baseline for future controlled comparison; Candidate B is the dialect-specific research candidate. The next step is license/provenance review and a reproducible benchmark specification. No weights have been downloaded and no external inference endpoint has been called.
