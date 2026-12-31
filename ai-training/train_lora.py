#!/usr/bin/env python3
"""QLoRA bootstrap for NEXORA AI. Requires a reviewed dataset and CUDA GPU."""
import argparse, json, os
from pathlib import Path

def load_jsonl(path):
    rows=[]
    with open(path, encoding="utf-8") as f:
        for n,line in enumerate(f,1):
            if not line.strip(): continue
            obj=json.loads(line)
            msgs=obj.get("messages")
            if not isinstance(msgs,list) or len(msgs)<2:
                raise ValueError(f"{path}:{n}: expected messages[] with user/assistant turns")
            if msgs[0].get("role")!="user" or msgs[-1].get("role")!="assistant":
                raise ValueError(f"{path}:{n}: conversation must start user and end assistant")
            if any(m.get("role") not in ("user","assistant","system") or not isinstance(m.get("content"),str) or not m["content"].strip() for m in msgs):
                raise ValueError(f"{path}:{n}: invalid message")
            rows.append({"messages":msgs})
    return rows

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument("--train",required=True); ap.add_argument("--validation",required=True)
    ap.add_argument("--output",required=True)
    ap.add_argument("--model",default="Qwen/Qwen2.5-3B-Instruct")
    ap.add_argument("--min-train",type=int,default=500); ap.add_argument("--min-validation",type=int,default=100)
    args=ap.parse_args()
    train=load_jsonl(args.train); valid=load_jsonl(args.validation)
    if len(train)<args.min_train or len(valid)<args.min_validation:
        raise SystemExit(f"DATA_GATE_FAILED: train={len(train)} (min {args.min_train}), validation={len(valid)} (min {args.min_validation}); no training started")
    import torch
    if not torch.cuda.is_available():
        raise SystemExit("CUDA_GPU_REQUIRED: no training started; do not silently fall back to CPU")
    from datasets import Dataset
    from transformers import AutoModelForCausalLM, AutoTokenizer, BitsAndBytesConfig
    from peft import LoraConfig
    from trl import SFTConfig, SFTTrainer
    tokenizer=AutoTokenizer.from_pretrained(args.model)
    quant=BitsAndBytesConfig(load_in_4bit=True, bnb_4bit_quant_type="nf4", bnb_4bit_compute_dtype=torch.bfloat16)
    model=AutoModelForCausalLM.from_pretrained(args.model, quantization_config=quant, device_map="auto")
    def render(row):
        return {"text":tokenizer.apply_chat_template(row["messages"], tokenize=False, add_generation_prompt=False)}
    train_ds=Dataset.from_list(train).map(render)
    valid_ds=Dataset.from_list(valid).map(render)
    peft=LoraConfig(r=16,lora_alpha=32,lora_dropout=0.05,bias="none",task_type="CAUSAL_LM",target_modules=["q_proj","k_proj","v_proj","o_proj","gate_proj","up_proj","down_proj"])
    cfg=SFTConfig(output_dir=args.output,num_train_epochs=2,per_device_train_batch_size=1,gradient_accumulation_steps=8,learning_rate=2e-4,logging_steps=10,eval_strategy="steps",eval_steps=50,save_steps=50,save_total_limit=2,bf16=torch.cuda.is_bf16_supported(),fp16=not torch.cuda.is_bf16_supported(),gradient_checkpointing=True,max_length=2048,packing=False,report_to="none")
    trainer=SFTTrainer(model=model,args=cfg,train_dataset=train_ds,eval_dataset=valid_ds,peft_config=peft,processing_class=tokenizer)
    trainer.train()
    trainer.save_model(args.output); tokenizer.save_pretrained(args.output)
    print(json.dumps({"status":"TRAINING_COMPLETED_EXPERIMENTAL","base_model":args.model,"train_examples":len(train),"validation_examples":len(valid),"output":str(Path(args.output).resolve())}))
if __name__=="__main__": main()
