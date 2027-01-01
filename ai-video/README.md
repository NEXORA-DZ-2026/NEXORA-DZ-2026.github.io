# NEXORA AI — Internal Video Production Foundation

This directory defines the first isolated, provider-neutral contract for owner-authorized video production. It is a foundation, **not a running browser recorder or renderer**.

## Goals
- One authored project can produce delivery profiles for TikTok, Instagram Reels, Facebook Reels, and YouTube Shorts.
- Preserve real NEXORA UI: capture must come from the authorized NEXORA browser session, not synthetic re-created screens.
- Keep orchestration, browser capture, media processing, storage, and audit under NEXORA-controlled infrastructure.
- No Runway, Canva, or other third-party video-generation API in the production path.
- Owner-only authorization, explicit capture scope, redaction of secrets/PII, and auditable job lifecycle.

## Owner-only creative video and music scope

The production feature is reserved for the NEXORA platform owner. Ordinary members must not see or invoke these controls or APIs. The owner may instruct the NEXORA AI robot in natural language to:
- create an original video from a brief or storyboard;
- create an original music video / video clip, matching visuals to an original or properly licensed song;
- write original lyrics, compose/generate an original song and soundtrack, and produce voiceover where the selected internal models support it;
- edit, assemble, caption, subtitle, and adapt owner-provided media when the owner has the necessary rights;
- produce one master project and export platform-specific versions for TikTok, Instagram Reels, Facebook Reels, and YouTube Shorts.

The robot should execute the requested workflow end-to-end when the required internal capabilities and resources are available, report any missing capability honestly, and never claim a render/export succeeded before the artifact is verified. "Any request" remains subject to safety, privacy, legal rights, resource limits, and owner authorization. Do not copy copyrighted songs or imitate a living artist's voice; use original or properly licensed audio. This creative generation path is distinct from the NEXORA app-tour recorder, which must capture the real existing UI rather than invent screens.

## Components to implement
1. **Job API** — accepts a validated project request and an owner authorization context; never accepts passwords, OTPs, cookies, or raw session tokens in job payloads.
2. **Orchestrator** — creates a bounded job, records state transitions, enforces per-stage timeouts and cancellation.
3. **Browser worker** — isolated Playwright/Chromium worker on NEXORA-controlled compute. It must use a short-lived, scoped session handoff and an allowlisted NEXORA origin; block arbitrary navigation and downloads.
4. **Capture pipeline** — records actual rendered pages, preserves current icons/covers, waits for fonts/media, and masks account identifiers, private messages, phone numbers, and notifications.
5. **Media renderer** — NEXORA-controlled FFmpeg worker; creates a master and platform-specific encodes from the same captured source.
6. **Storage and delivery** — private object storage, expiring owner-only preview links, checksum, retention policy, and deletion.
7. **Audit and tests** — record job ID, actor, selected pages, profile, timings, warnings, and output hashes; never log secrets or captured private content.

## Platform delivery profiles
The current machine-readable profiles are technical defaults only. Platform specifications and upload/API rules must be revalidated before each production release. The system should export files locally first; direct publishing requires separate official platform integrations and explicit account authorization.

## Job contract
A request should identify:
- a stable project ID and an explicit list of pages to capture;
- output platforms from the supported allowlist;
- a visual-safe mode (default on);
- a requested duration target and language for captions/voiceover;
- an idempotency key.

The validator recursively rejects credential-like key aliases (including token/secret suffixes), URL and data-URI schemes, arbitrary external references, and unapproved platform names. Owner authorization must be supplied as trusted server-side `authenticated_user_id` and configured `owner_user_id` arguments; missing identity context fails closed. The payload's `actor_role` is only a consistency check and is never proof of identity. Never populate these arguments from client-submitted fields. The runtime must independently enforce authorization and network egress restrictions.

## Release gates
Do not mark this feature complete until:
- browser capture runs against a staging NEXORA deployment;
- every target page is captured with the original UI assets;
- redaction tests pass on seeded synthetic private data;
- four platform exports pass media probing (dimensions, codec, duration, audio);
- cancellation, retry, timeout, duplicate submission, and storage access tests pass;
- owner-only authorization is verified from a non-owner account;
- a human tests the exported videos on an Android phone.

## Current status
Implemented here: platform profile contract, strict request validator, 15 authored unit tests, and CI syntax/test workflow. The latest regression tests cover credential aliases, external URLs, data URIs, and server-authenticated owner identity; CI execution for the latest commits is pending.

Not implemented or verified yet: hosted browser worker, secure session handoff, live capture, FFmpeg rendering, voice synthesis, object-storage delivery, platform upload, and production deployment. No real video is generated by this repository change alone.
