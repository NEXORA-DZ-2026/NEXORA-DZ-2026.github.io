# NEXORA AI — controlled fine-tuning pipeline

This directory is a training pipeline bootstrap, **not a trained model**. No model weights are produced by committing these files.

## Candidate base model
Initial candidate: `Qwen/Qwen2.5-3B-Instruct` (open-weight; verify the exact upstream model-card license and revision before any production use). It is a practical first Arabic/multilingual LoRA candidate, not a claim that it is frontier-level.

## Data contract
Prepare `data/train.jsonl` and `data/validation.jsonl`. One JSON object per line:
`{"messages":[{"role":"user","content":"..."},{"role":"assistant","content":"..."}]}`
Use only licensed, consented, synthetic, or otherwise lawfully usable material. Remove personal data, secrets, account identifiers, phone numbers, OTPs, private messages, and copyrighted material without permission. Keep validation examples separate from training. Include Algerian Darija, Modern Standard Arabic, French, and English; include refusal/privacy/tool-honesty examples.

Minimum gate: 500 valid training examples and 100 validation examples. This is only a smoke-test threshold, not sufficient evidence of production quality. A serious release requires a substantially larger, reviewed corpus and held-out evaluation.

## Run on an authorized GPU host
Python 3.10+ with a CUDA GPU. Install pinned dependencies from a reviewed lockfile before production use. For a first controlled experiment:

```bash
pip install "torch>=2.2" "transformers>=4.46,<5" "datasets>=3,<4" "peft>=0.13" "trl>=0.12" "accelerate>=1" "bitsandbytes>=0.44"
python train_lora.py --train data/train.jsonl --validation data/validation.jsonl --output artifacts/nexora-qwen25-3b-lora
```

The script uses 4-bit loading and LoRA adapters; it does not overwrite the live NEXORA chat provider. The result remains an experimental artifact until its license, hashes, safety, privacy, regression, latency, and quality evaluations are reviewed. Register it in `nexora_ai_model_registry` only after artifact creation and evaluation; keep deployment disabled until an explicit owner release decision.

## No production cutover
The current `nexora-ai-chat` Edge Function still calls the OpenAI Chat Completions API. This training bootstrap does not change that function or user traffic. Do not route production traffic to an untrained or unevaluated artifact.
