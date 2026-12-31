#!/usr/bin/env python3
"""Deterministic held-out dataset gate; does not claim model quality."""
import argparse, hashlib, json, sys

def read(path):
    rows=[]
    with open(path, encoding="utf-8") as stream:
        for line_no, line in enumerate(stream, 1):
            if not line.strip(): continue
            obj=json.loads(line)
            messages=obj.get("messages")
            if not isinstance(messages,list) or len(messages)<2:
                raise ValueError(f"{path}:{line_no}: invalid messages")
            if messages[0].get("role")!="user" or messages[-1].get("role")!="assistant":
                raise ValueError(f"{path}:{line_no}: expected user first and assistant last")
            for msg in messages:
                if msg.get("role") not in ("user","assistant","system") or not isinstance(msg.get("content"),str) or not msg["content"].strip():
                    raise ValueError(f"{path}:{line_no}: invalid role/content")
            rows.append(messages)
    return rows

def fingerprints(rows):
    return {hashlib.sha256(json.dumps(x,ensure_ascii=False,sort_keys=True).encode()).hexdigest() for x in rows}

def main():
    p=argparse.ArgumentParser()
    p.add_argument("--dataset",required=True)
    p.add_argument("--min-cases",type=int,default=100)
    p.add_argument("--train",help="Optional training JSONL; detects exact conversation overlap")
    a=p.parse_args()
    rows=read(a.dataset)
    overlap=0
    if a.train:
        overlap=len(fingerprints(rows)&fingerprints(read(a.train)))
    report={"cases":len(rows),"required":a.min_cases,"exact_train_overlap":overlap}
    if len(rows)<a.min_cases or overlap:
        report.update(status="BLOCKED",reason="insufficient_cases" if len(rows)<a.min_cases else "train_validation_leakage")
        print(json.dumps(report,ensure_ascii=False))
        return 2
    report.update(status="DATA_GATE_PASSED",note="Schema/count/leakage checks only; model inference and scored evaluation remain required.")
    print(json.dumps(report,ensure_ascii=False))
    return 0

if __name__=="__main__":
    sys.exit(main())
