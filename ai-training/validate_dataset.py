#!/usr/bin/env python3
"""Validate NEXORA AI train/validation JSONL integrity before training."""
import argparse
import hashlib
import json
import sys


def load_rows(path):
    rows = []
    seen = set()
    with open(path, encoding="utf-8") as stream:
        for line_no, line in enumerate(stream, 1):
            if not line.strip():
                continue
            try:
                obj = json.loads(line)
            except json.JSONDecodeError as exc:
                raise ValueError(f"{path}:{line_no}: invalid JSON: {exc.msg}") from exc
            messages = obj.get("messages") if isinstance(obj, dict) else None
            if not isinstance(messages, list) or len(messages) < 2:
                raise ValueError(f"{path}:{line_no}: messages must contain at least two turns")
            if messages[0].get("role") != "user" or messages[-1].get("role") != "assistant":
                raise ValueError(f"{path}:{line_no}: conversation must start with user and end with assistant")
            for message in messages:
                if not isinstance(message, dict) or message.get("role") not in ("system", "user", "assistant"):
                    raise ValueError(f"{path}:{line_no}: unsupported message role")
                content = message.get("content")
                if not isinstance(content, str) or not content.strip():
                    raise ValueError(f"{path}:{line_no}: message content must be non-empty text")
            canonical = json.dumps(messages, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
            fingerprint = hashlib.sha256(canonical.encode("utf-8")).hexdigest()
            if fingerprint in seen:
                raise ValueError(f"{path}:{line_no}: duplicate conversation within dataset")
            seen.add(fingerprint)
            rows.append({"messages": messages})
    return rows, seen


def validate(train_path, validation_path, min_train=500, min_validation=100):
    train, train_hashes = load_rows(train_path)
    validation, validation_hashes = load_rows(validation_path)
    overlap = train_hashes & validation_hashes
    if overlap:
        raise ValueError(f"TRAIN_VALIDATION_LEAKAGE: {len(overlap)} exact duplicate conversation(s)")
    if min_train < 1 or min_validation < 1:
        raise ValueError("minimum dataset sizes must be positive")
    if len(train) < min_train or len(validation) < min_validation:
        raise ValueError(
            f"DATA_GATE_FAILED: train={len(train)}/{min_train}, "
            f"validation={len(validation)}/{min_validation}"
        )
    return {"status": "DATA_INTEGRITY_PASSED", "train_examples": len(train),
            "validation_examples": len(validation), "exact_overlap": 0}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--train", required=True)
    parser.add_argument("--validation", required=True)
    parser.add_argument("--min-train", type=int, default=500)
    parser.add_argument("--min-validation", type=int, default=100)
    args = parser.parse_args()
    try:
        print(json.dumps(validate(args.train, args.validation, args.min_train, args.min_validation),
                         ensure_ascii=False))
        return 0
    except (OSError, ValueError) as exc:
        print(json.dumps({"status": "BLOCKED", "reason": str(exc)}, ensure_ascii=False))
        return 2


if __name__ == "__main__":
    sys.exit(main())
