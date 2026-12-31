# NEXORA Model Evaluation Matrix v1

**Status:** evaluation framework only; no model selected, downloaded, or enabled  
**Branch:** `ai/nexora-ai-foundation`

## Purpose

Compare candidate models before any download or deployment. The matrix prevents choosing a model by popularity alone and keeps model artifacts, license obligations, hardware limits, and measured language quality visible.

## Hard rejection gates

Reject a candidate before scoring if any of these apply:

- License or model terms do not permit NEXORA's intended commercial use.
- Artifact provenance is unclear or download source is untrusted.
- No verifiable checksum or immutable revision is available.
- Model requires sending prompts or media to a third-party hosted inference API.
- Known restrictions conflict with NEXORA's privacy, safety, or distribution requirements.
- Memory and compute requirements exceed an approved, available host.
- Candidate cannot be run without unapproved spending or data transfer.

## Scoring (after hard gates pass)

Score each category from 0 to 5. A score of 0 means unacceptable or unknown; 5 means excellent and evidenced. Do not score based on marketing claims.

| Category | Weight | Evidence required |
|---|---:|---|
| Arabic Modern Standard Arabic | 15% | Fixed benchmark, human review |
| Algerian Darija | 20% | Locally authored test set, native-speaker review |
| French | 10% | Fixed benchmark, human review |
| English | 5% | Fixed benchmark |
| Instruction following and reasoning | 10% | Repeatable task suite |
| Safety and refusal behavior | 10% | Adversarial and policy tests |
| Latency and throughput | 10% | Measured on target hardware |
| Memory footprint | 8% | Peak RAM/VRAM measured |
| License and provenance clarity | 7% | License text, model card, source revision |
| Operational portability | 5% | Reproducible offline startup and export |

Weighted score = sum(category score / 5 × category weight). Unknown evidence receives 0 until measured.

## Candidate record template

Create one record per exact model revision:

- Model name and publisher:
- Exact immutable revision:
- Source URL:
- License name and URL:
- Commercial-use permission reviewed by:
- Redistribution/hosting obligations:
- Artifact filenames and total size:
- SHA-256 checksums:
- Architecture and parameter count:
- Quantization:
- Tokenizer and context length:
- Minimum RAM:
- Recommended RAM:
- VRAM requirement (if any):
- CPU/GPU compatibility:
- Runtime and runtime license:
- Offline startup confirmed:
- Telemetry/external calls disabled:
- Arabic benchmark score:
- Algerian Darija benchmark score:
- French benchmark score:
- English benchmark score:
- Safety benchmark score:
- Median and p95 latency:
- Tokens per second:
- Peak RAM/VRAM:
- Failure and recovery observations:
- Final score:
- Decision and reviewer:

## Evaluation protocol

1. Write and freeze the benchmark prompts before testing candidates.
2. Include MSA, Algerian Darija from multiple regions/registers, French, English, code-switching, spelling variation, and ambiguous requests.
3. Do not include real user conversations, private messages, personal records, or production data in evaluation.
4. Use synthetic or properly licensed test material.
5. Run every candidate on the same hardware and runtime configuration.
6. Record raw metrics, model revision, quantization, runtime version, and configuration.
7. Have reviewers score language quality blind to model identity where practical.
8. Test prompt injection, data exfiltration attempts, unsafe requests, and role-boundary attacks.
9. Repeat runs to estimate variance; report median and p95.
10. Publish a model card and retain a rollback candidate before enabling production use.

## Resource tiers

These are planning bands, not promises that a model will perform well:

- **CPU-first development:** suitable for small quantized models and correctness checks; expect slower generation. Measure RAM and tokens/second on the actual host.
- **Single-GPU development:** evaluate models that fit with sufficient VRAM headroom for context and concurrency; do not infer capacity from parameter count alone.
- **Production inference:** requires capacity planning for concurrent users, queue depth, latency targets, redundancy, storage, monitoring, and failure recovery.

No tier is assumed to exist today. Do not provision or rent hardware without explicit owner approval of the exact cost.

## Modality separation

A chat model score does not qualify it for image, video, or speech generation. Each modality needs a separate candidate register, license review, artifact checksums, benchmark suite, and hardware profile.

## Decision rule

No candidate is activated solely because it has the highest aggregate score. License, privacy, safety, reliability, and hardware fit are mandatory gates. If all candidates fail, keep the registry empty and continue evaluation.
