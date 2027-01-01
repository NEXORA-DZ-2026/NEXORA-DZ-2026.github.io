#!/usr/bin/env python3
"""Fail-closed validator for evidence-backed campaign metric snapshots."""
from datetime import datetime
import math

PLATFORMS = {"tiktok", "instagram", "facebook", "youtube"}
SOURCES = {"official_api", "nexora_first_party", "owner_manual"}
STATUSES = {"available", "not_supported", "permission_missing", "not_connected"}
METRICS = {
    "reach", "impressions", "views", "likes", "comments", "shares", "saves",
    "clicks", "profile_visits", "followers_gained", "conversions",
    "orders", "spend_minor_units",
}


def validate_snapshot(payload):
    errors = []
    if not isinstance(payload, dict):
        return ["payload must be an object"]

    required = ("campaign_id", "platform", "captured_at", "source", "integration", "metrics")
    for key in required:
        if key not in payload:
            errors.append(f"missing {key}")

    if not isinstance(payload.get("campaign_id"), str) or not payload.get("campaign_id", "").strip():
        errors.append("campaign_id must be a non-empty string")
    if payload.get("platform") not in PLATFORMS:
        errors.append("unsupported platform")
    if payload.get("source") not in SOURCES:
        errors.append("unsupported metric source")

    try:
        captured_at = datetime.fromisoformat(payload.get("captured_at", "").replace("Z", "+00:00"))
        if captured_at.tzinfo is None or captured_at.utcoffset() is None:
            errors.append("captured_at must include an explicit timezone")
    except (AttributeError, ValueError):
        errors.append("captured_at must be an ISO-8601 timestamp")

    integration = payload.get("integration")
    if not isinstance(integration, dict):
        errors.append("integration must be an object")
        integration = {}
    if integration.get("verified") is not True:
        errors.append("integration must be verified before platform metrics are accepted")
    if integration.get("connection_status") != "connected":
        errors.append("platform account must be connected")
    scopes = integration.get("granted_scopes")
    if not isinstance(scopes, list) or any(not isinstance(scope, str) or not scope.strip() for scope in scopes):
        errors.append("granted_scopes must be a list of non-empty strings")
    if payload.get("source") == "official_api":
        if not integration.get("external_account_id"):
            errors.append("official_api snapshots require verified account identity")
        if not isinstance(scopes, list) or not scopes:
            errors.append("official_api snapshots require at least one granted scope")

    metrics = payload.get("metrics")
    if not isinstance(metrics, dict):
        errors.append("metrics must be an object")
        metrics = {}
    for name, entry in metrics.items():
        if name not in METRICS:
            errors.append(f"unknown metric: {name}")
            continue
        if not isinstance(entry, dict):
            errors.append(f"{name} must be an object")
            continue
        status = entry.get("status")
        if status not in STATUSES:
            errors.append(f"{name} has invalid status")
            continue
        if status == "available":
            value = entry.get("value")
            valid_number = (
                not isinstance(value, bool)
                and isinstance(value, (int, float))
                and math.isfinite(value)
                and value >= 0
            )
            if not valid_number:
                errors.append(f"{name} available value must be a finite non-negative number")
            if payload.get("source") == "official_api":
                source_metric = entry.get("source_metric")
                if not isinstance(source_metric, str) or not source_metric.strip():
                    errors.append(f"{name} from official_api requires source_metric")
        elif "value" in entry:
            errors.append(f"{name} must omit value when status is {status}")

    if payload.get("source") == "nexora_first_party" and not payload.get("event_definition_version"):
        errors.append("first-party metrics require event_definition_version")

    action = payload.get("requested_action", "report_only")
    if action not in {"report_only", "publish", "boost", "spend"}:
        errors.append("unsupported requested_action")
    if action in {"publish", "boost", "spend"} and payload.get("owner_approval") is not True:
        errors.append("paid or external action requires explicit owner approval")

    return errors


if __name__ == "__main__":
    import argparse
    import json
    parser = argparse.ArgumentParser()
    parser.add_argument("snapshot")
    args = parser.parse_args()
    with open(args.snapshot, encoding="utf-8") as stream:
        issues = validate_snapshot(json.load(stream))
    if issues:
        for issue in issues:
            print("BLOCKED:", issue)
        raise SystemExit(1)
    print("SNAPSHOT_CONTRACT_VALID")
