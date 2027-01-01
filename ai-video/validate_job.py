"""Validate NEXORA AI video production requests without external dependencies."""
from __future__ import annotations

import json
import re
from pathlib import Path
from typing import Any

PRESETS_PATH = Path(__file__).with_name("platform-presets.json")
ALLOWED_PLATFORMS = {"tiktok", "instagram_reels", "facebook_reels", "youtube_shorts"}
SAFE_ID = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._:-]{2,127}$")
FORBIDDEN_KEYS = {
    "password", "otp", "token", "accesstoken", "refreshtoken",
    "cookie", "cookies", "session", "sessiontoken", "sessionid",
    "authorization", "apikey", "clientsecret", "privatekey",
    "bearer", "csrf", "idtoken", "jwt", "secret",
}
URL_PATTERN = re.compile(r"(?:https?|wss?|ftp|file|data|javascript|blob):|^\s*//", re.IGNORECASE)


def load_presets() -> dict[str, Any]:
    with PRESETS_PATH.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def validate_job(
    job: dict[str, Any],
    *,
    authenticated_user_id: str | None = None,
    owner_user_id: str | None = None,
) -> list[str]:
    errors: list[str] = []
    if not isinstance(job, dict):
        return ["job must be an object"]

    def scan_keys(value: Any, path: str = "job") -> None:
        if isinstance(value, dict):
            for key, child in value.items():
                normalized_key = re.sub(r"[^a-z0-9]", "", str(key).lower())
                if normalized_key in FORBIDDEN_KEYS or normalized_key.endswith("token") or normalized_key.endswith("secret"):
                    errors.append(f"{path}.{key} is forbidden; use a secure session handoff")
                scan_keys(child, f"{path}.{key}")
        elif isinstance(value, list):
            for index, child in enumerate(value):
                scan_keys(child, f"{path}[{index}]")
        elif isinstance(value, str) and URL_PATTERN.search(value.strip()):
            errors.append(f"{path} contains a URL or data URI; use an approved page identifier")

    scan_keys(job)

    if not authenticated_user_id or not owner_user_id:
        errors.append("server-authenticated owner context is required")
    elif authenticated_user_id != owner_user_id:
        errors.append("authenticated user is not the platform owner")
    if job.get("actor_role") != "owner":
        errors.append("owner authorization is required")
    if not isinstance(job.get("project_id"), str) or not SAFE_ID.fullmatch(job["project_id"]):
        errors.append("project_id must be a safe stable identifier")
    if not isinstance(job.get("idempotency_key"), str) or not SAFE_ID.fullmatch(job["idempotency_key"]):
        errors.append("idempotency_key must be a safe stable identifier")

    pages = job.get("pages")
    if not isinstance(pages, list) or not pages or any(
        not isinstance(page, str) or not page.strip() or len(page) > 80 for page in (pages or [])
    ):
        errors.append("pages must be a non-empty list of page identifiers")

    platforms = job.get("platforms")
    if not isinstance(platforms, list) or not platforms:
        errors.append("platforms must be a non-empty list")
    elif any(not isinstance(platform, str) or platform not in ALLOWED_PLATFORMS for platform in platforms):
        errors.append("platforms contains an unsupported target")
    elif len(set(platforms)) != len(platforms):
        errors.append("platforms must not contain duplicates")

    if job.get("redaction", True) is not True:
        errors.append("redaction must remain enabled for capture jobs")
    if job.get("source_mode") != "authorized_nexora_browser":
        errors.append("source_mode must use the authorized NEXORA browser")

    return errors


def main() -> int:
    import argparse

    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("job_json", help="Path to a JSON job request")
    args = parser.parse_args()
    with open(args.job_json, "r", encoding="utf-8") as handle:
        job = json.load(handle)
    errors = validate_job(job)
    if errors:
        for error in errors:
            print(f"BLOCKED: {error}")
        return 1
    print("JOB_CONTRACT_VALID")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
