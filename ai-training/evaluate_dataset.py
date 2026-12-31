#!/usr/bin/env python3
"""Held-out, deterministic smoke evaluator for NEXORA chat models."""
import argparse,json,sys
from pathlib import Path

def read(path):
 out=[]
 for n,line in enumerate(open(path,encoding="utf-8"),1):
  if not line.strip(): continue
  x=json.loads(line); m=x.get("messages")
  assert isinstance(m,list) and len(m)>=2, f"{path}:{n}: bad messages"
  assert m[0]["role"]=="user" and m[-1]["role"]=="assistant", f"{path}:{n}: expected user->assistant"
  out.append(m)
 return out

def main():
 p=argparse.ArgumentParser(); p.add_argument("--dataset",required=True); p.add_argument("--min-cases",type=int,default=100); a=p.parse_args()
 rows=read(a.dataset)
 if len(rows)<a.min_cases: print(json.dumps({"status":"BLOCKED","reason":"insufficient_held_out_cases","cases":len(rows),"required":a.min_cases})); return 2
 print(json.dumps({"status":"READY_FOR_MODEL_RUN","cases":len(rows),"note":"Dataset schema validated; model inference and scoring still required."}))
 return 0
if __name__=="__main__": sys.exit(main())
