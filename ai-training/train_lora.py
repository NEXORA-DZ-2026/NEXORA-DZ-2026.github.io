#!/usr/bin/env python3
"""QLoRA bootstrap for NEXORA AI. Requires reviewed data and a CUDA GPU."""
import argparse
import json
from pathlib import Path

from validate_dataset import validate


def load_jsonl(path):
    rows = []
    with open(path, encoding="utf-8") as stream:
        for line_no, line in enumerate(stream, 1):
            if not line.strip():
                continue
            obj = json.loads(line)
            messages = obj.get("messages") if isinstance(obj, dict) else None
            if not isinstance(messages, list) or len(messages) < 2:
                raise ValueError(f"{path}:{line_no}: expected messages[] with user/assistant turns")
            if messages[0].get("role") != "user" or messages[-1].get("role") != "assistant":
                raise ValueError(f"{path}:{line_no}: conversation must start user and end assistant")
            if any(not isinstance(m, dict) or m.get("role") not in ("user", "assistant", "system")
                   or not isinstance(m.get("content"), str) or not m["content"].strip()
                   for m in messages):
                raise ValueError(f"{path}:{line_no}: invalid message")
            rows.append({"messages": messages})
    return rows


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--train", required=True)
    parser.add_argument("--validation", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--model", default="Qwen/Qwen2.5-3B-Instruct")
    parser.add_argument("--min-train", type=int, default=500)
    parser.add_argument("--min-validation", type=int, default=100)
    args = parser.parse_args()

    # Fail closed before importing GPU libraries or downloading model weights.
    report = validate(args.train, args.validation, args.min_train, args.min_validation)
    print(json.dumps(report, ensure_ascii=False))
    train = load_jsonl(args.train)
    valid = load_jsonl(args.validation)

    import torch
    if not torch.cuda.is_available():
        raise SystemExit("CUDA_GPU_REQUIRED: no training started; do not silently fall back to CPU")

    from datasets import Dataset
    from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
    from peft import LoraConfig
    from trl import SFTConfig, SFTTrainer

    tokenizer = AutoTokenizer.from_pretrained(args.model)
    quant = BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4",
                               bnb_4bit_compute_dtype=torch.bfloat16)
    model = AutoModelForCausalLM.from_pretrained(
        args.model, quantization_config=quant, device_map="auto"
    )

    def render(row):
        return {"text": tokenizer.apply_chat_template(
            row["messages"], tokenize=False, add_generation_prompt=False
        )}

    train_ds = Dataset.from_list(train).map(render)
    valid_ds = Dataset.from_list(valid).map(render)
    peft = LoraConfig(
        r=16, lora_alpha=32, lora_dropout=0.05, bias="none",
        task_type="CAUSAL_LM",
        target_modules=["q_proj", "k_proj", "v_proj", "o_proj",
                        "gate_proj", "up_proj", "down_proj"],
    )
    config = SFTConfig(
        output_dir=args.output, num_train_epochs=2, per_device_train_batch_size=1,
        gradient_accumulation_steps=8, learning_rate=2e-4, logging_steps=10,
        eval_strategy="steps", eval_steps=50, save_steps=50, save_total_limit=2,
        bf16=torch.cuda.is_bf16_supported(), fp16=not torch.cuda.is_bf16_supported(),
        gradient_checkpointing=True, max_length=2048, packing=False, report_to="none",
    )
    trainer = SFTTrainer(
        model=model, args=config, train_dataset=train_ds, eval_dataset=valid_ds,
        peft_config=peft, processing_class=tokenizer,
    )
    trainer.train()
    trainer.save_model(args.output)
    tokenizer.save_pretrained(args.output)
    print(json.dumps({
        "status": "TRAINING_COMPLETED_EXPERIMENTAL",
        "base_model": args.model,
        "train_examples": len(train),
        "validation_examples": len(valid),
        "output": str(Path(args.output).resolve()),
    }))


if __name__ == "__main__":
    main()
