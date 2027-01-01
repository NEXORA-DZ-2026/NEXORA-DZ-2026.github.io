# NEXORA Owned Image & Video Generation Platform

Status: architecture baseline only — no model is registered, no weights are deployed, and no inference worker is running.

## Ownership objective

NEXORA owns the product surface, orchestration, job lifecycle, policy, storage integration, evaluation, and deployment configuration. Image and video inference must run on compute controlled by NEXORA (dedicated GPU hosts or a private GPU cluster). Open-weight model artifacts may be used only after license, provenance, safety, and commercial-use review. An external hosted generation API is not an acceptable production inference dependency for the independent tier.

Owning the serving stack is not the same as owning the model weights or having trained a foundation model. Any upstream open-weight model must be attributed and recorded as an upstream dependency until NEXORA fine-tunes or trains its own model.

## Verified current baseline (read-only inspection, 2027-01-01)

- `nexora-ai-chat` is an active Supabase Edge Function that calls the OpenAI chat-completions API. It is a chat service, not an image/video inference worker.
- `nexora-video-sync` is an active function that imports public YouTube feed metadata. It does not generate video.
- The product studio page explicitly describes generation as not enabled.
- `public.nexora_ai_model_registry` exists with fields for capabilities, source kind, license reference, artifact digest, runtime adapter version, hardware profile, limits, evaluation report, deployment state, and external-network approval.
- A read-only query returned zero rows from the model registry. Therefore no model is currently registered as deployed there.
- `public.nexora_ai_generation_jobs` has RLS enabled, a constrained capability/status vocabulary, a per-user client-request uniqueness constraint, and only an authenticated SELECT policy for the owning user was returned by the policy catalog query. No matching public/private generation-job or model-management RPC was found by name. No worker consumer was verified.
- No production schema, secrets, deployment, model registry rows, or user data were changed during this inspection.

## Target architecture

1. **Owner control plane** — owner-only model registry, capability toggles, quotas, job inspection, safety settings, rollout/rollback, and audit trail. Browser clients never receive provider credentials or service-role keys.
2. **NEXORA generation API** — authenticated request validation, owner/user authorization, idempotency, request fingerprinting, quotas, safety checks, and durable job creation.
3. **Durable queue** — PostgreSQL job state machine: queued → leased → running → storing → succeeded; retryable failures return to queued; terminal failures become failed. Claims use leases and concurrency-safe locking. Every state transition is auditable.
4. **Private inference workers** — GPU workers deployed on NEXORA-controlled compute, with pinned container/runtime versions and locally mounted, checksum-verified model artifacts. Workers have no public ingress. They pull bounded jobs from the control plane and return only output metadata and private object paths.
5. **Image pipeline** — NEXORA-trained text-to-image and image-to-image; later inpainting, outpainting, upscaling, character consistency, and product-preserving workflows. Model/version and exact prompt/config are recorded per job.
6. **Music pipeline** — original lyric drafting, melody and harmony composition, arrangement, instrument/performance generation, singing voice generation, mixing, and mastering. Each layer is versioned and traceable. Users can supply genre, mood, language, tempo, instruments, vocal style, and structure. Training data and voice identities require documented rights and consent; do not imitate a living artist's identifiable voice without authorization.
7. **Film and video pipeline** — script and episode development, synopsis, treatment, scene/shot breakdown, storyboard, character/location continuity, text/image-to-video, camera/motion direction, dialogue, sound design, score, editing, subtitles, and final render. Support music videos, short films, feature films, and series. Keep character bibles, scene references, shot lists, and timelines as reusable project assets. Video generation is asynchronous, duration/resolution/frame-rate capped, and compute bounded.
8. **Private media storage** — generated outputs are written to a private NEXORA bucket, scanned and validated, then exposed through short-lived authorized URLs. No public object path is trusted as authorization.
9. **Evaluation and release gates** — fixed image/audio/video test sets; prompt adherence, artifact validity, safety, temporal consistency, identity/product consistency, musical structure, audio quality, intelligibility, sync, latency, VRAM, failure rate, and per-output compute cost. Similarity screening uses licensed reference corpora and is a risk signal, not proof of global uniqueness. A model cannot be marked ready until required tests pass.
10. **Observability** — structured metadata only; no secrets, raw auth tokens, or private prompts in ordinary logs. Metrics include queue age, worker health, GPU utilization, generation latency, failures, and storage errors.

## Model selection policy

- Select candidates by capability, commercial license, redistribution/hosting terms, model-card provenance, safety characteristics, hardware fit, and evaluation results.
- Pin exact artifact revisions and SHA-256 digests. Never download mutable `main` artifacts in production.
- Keep image and video model families independently deployable; do not assume one checkpoint supports both.
- Begin with licensed open-weight checkpoints for self-hosted inference. Fine-tuning and NEXORA-specific training are later work and require a lawful, documented dataset, consent/rights review, data governance, and dedicated compute.
- Do not claim NEXORA trained or owns an upstream foundation model merely because NEXORA hosts it.


## Multilingual localization and language transformation

NEXORA AI Studio must support localization of user-owned or authorized songs, videos, films, and series into multiple languages, while preserving meaning, artistic intent, timing, and continuity.

- **Video/film/series:** speech recognition and transcription; editable subtitle translation; translated captions; translated dialogue scripts; voice-over and dubbing; speaker diarization; timing alignment; optional consented voice matching; lip-sync where technically supported; preserve original soundtrack, ambience, and effects as separate stems. Let creators choose subtitles only, voice-over, full dubbing, or bilingual versions.
- **Songs:** translate/adapt lyrics to sing naturally in the target language, preserving meaning and rhyme where possible; regenerate or re-record vocals in the target language; re-align syllables and phrasing to melody and tempo; preserve or regenerate instrumental stems; provide side-by-side original and localized versions. A literal translation is not automatically singable, so lyric adaptation is an editable creative step.
- **Series:** maintain a series glossary, character names, relationships, terminology, tone, pronunciation guide, and voice casting sheet across every episode. Reuse approved translations and voice settings to preserve continuity.
- **Creator controls:** select source and target languages, dialect, formal/informal register, subtitle format, voice type, speaking speed, and whether to preserve the original voice characteristics. Any voice cloning or identity matching requires documented consent and must not impersonate a real person without authorization.
- **Quality checks:** human-editable transcripts, translation review, timing/reading-speed checks, pronunciation checks, audio/video sync, subtitle coverage, and scene/character continuity. Keep original assets and reversible versions; never overwrite the source.
- **Rights and honesty:** translate/dub only content the user owns or is authorized to adapt. Do not promise perfect translation or lip-sync; mark uncertain phrases and provide review tools.

### Multilingual delivery phase
- [ ] Build ASR/transcription, translation memory, subtitle editing, and export pipelines.
- [ ] Build multilingual dubbing and audio stem alignment with consent and provenance controls.
- [ ] Build singable lyric adaptation and target-language vocal generation.
- [ ] Add series-wide glossary and character/voice continuity.
- [ ] Evaluate language quality, dialect handling, timing, pronunciation, sync, and creator editability across supported languages.

## Security and operational gates

- Production generation remains disabled until GPU capacity, private networking, secret management, worker authentication, tenant isolation, queue leases, storage policies, content moderation, abuse controls, monitoring, backup/recovery, and incident procedures are verified.
- Workers must not have unrestricted access to the production database. Use a narrowly scoped service identity and explicit job-claim/complete RPC contract.
- Do not run untrusted model code or custom nodes in the production worker image.
- Set maximum input bytes, dimensions, duration, frames, concurrent jobs, per-user quotas, and wall-clock timeouts.
- A worker must never report success before the output is uploaded, verified, and linked to the job.
- Rollback must stop new claims without corrupting already-running jobs.

## Delivery phases

### Phase A — inventory and contract
- [x] Confirm existing AI Edge Functions and distinguish chat, video-feed import, and generation.
- [x] Inspect model registry schema and confirm it currently has no registered model rows.
- [x] Record the architecture and production gates.
- [x] Inspect generation-job constraints and RLS: owner-scoped SELECT policy; no matching generation/model RPC found by name. Triggers and frontend call sites still need review.
- [ ] Define the worker protocol and add isolated contract tests.

### Phase B — NEXORA-owned image model
- [ ] Define architecture, data rights, training objective, and evaluation corpus.
- [ ] Build reproducible training and GPU inference pipelines under NEXORA control.
- [ ] Train NEXORA image model weights; record datasets, code revision, configuration, and artifact hashes.
- [ ] Implement image jobs, private storage, output validation, and owner controls.
- [ ] Pass quality, safety, isolation, load, and recovery tests.

### Phase C — NEXORA-owned music model and studio
- [ ] Define rights-cleared text, score, performance, and voice datasets.
- [ ] Build lyric/composition/arrangement/audio-generation training and inference components.
- [ ] Train NEXORA-owned music and vocal generation weights; keep voice consent and provenance records.
- [ ] Build song project editor, stems, mixing/mastering, export, and similarity-risk review.
- [ ] Pass musicality, audio quality, safety, rights, and reproducibility tests.

### Phase D — NEXORA-owned cinematic/video model and studio
- [ ] Define rights-cleared video, motion, scene, and audiovisual training datasets.
- [ ] Build storyboard/script/shot-planning tools and NEXORA-owned video training/inference components.
- [ ] Train NEXORA-owned video model weights; record training provenance and artifact hashes.
- [ ] Build project continuity, character/location references, timeline, audio sync, rendering, and export.
- [ ] Pass temporal consistency, audiovisual sync, safety, load, and recovery tests.

### Phase E — integrated creative studio
- [ ] Connect original songs to music-video production.
- [ ] Connect scripts and series bibles to scene/episode production.
- [ ] Provide project assets, editable timelines, reusable characters, and version history.
- [ ] Compare every release against fixed evaluation sets and publish only after acceptance gates.

## Current truth

This document is an architecture baseline, not an implementation claim. No image/video model has been downloaded, registered, trained, deployed, or tested. No GPU server has been provisioned. Production remains unchanged.

## Cross-platform video adaptation and multi-format publishing

A single creative project must be adaptable into platform-specific deliverables without destroying or replacing the original master. This is a first-class capability of the NEXORA video/music-video studio, not a simple resize button and not a dependency on a third-party editing service.

### Creator workflow

1. Create or import an authorized source video and preserve it as an immutable master asset.
2. Choose one or more target outputs (for example TikTok, YouTube long-form, YouTube Shorts, Facebook Feed, Facebook Reels, and Instagram Reels/Stories).
3. Generate a separate editable rendition for each target from the same source timeline.
4. Preview each rendition, inspect automated reframing and safe areas, and manually adjust crop, focal point, scene boundaries, captions, overlays, audio, and duration.
5. Export each rendition independently while retaining links to the source project, source media, edit decisions, model/runtime versions, and export settings.

### Rendition profiles

Profiles are versioned configuration, not hard-coded assumptions. Each profile records supported aspect ratios, resolution and frame-rate choices, duration constraints where applicable, container/codec/audio settings, caption treatment, and interface-safe regions. Platform specifications change; profiles must be reviewed and updated from official platform documentation before release.

Initial profile targets:
- TikTok: vertical 9:16 as the default short-form rendition.
- YouTube: landscape 16:9 for standard videos; vertical 9:16 for Shorts.
- Facebook: feed and Reels renditions with suitable landscape, square 1:1, or vertical framing according to the selected placement.
- Instagram: Reels/Stories vertical and feed-compatible variants.

Never state that one profile is universally optimal for every placement. The creator chooses the destination and can override defaults.

### Adaptation engine requirements

- **Non-destructive reframing:** preserve the source master; create new crop/transform decisions per rendition.
- **Subject-aware tracking:** detect and track relevant people, products, action, and focal objects across shots; keep important subjects inside the target frame. Fall back to a review flag when confidence is low.
- **Shot-aware composition:** choose per-shot framing, avoid cutting faces, hands, products, or essential text, and allow different focal points for different shots.
- **Timeline adaptation:** optionally shorten, reorder, or select shots for a target duration, but never silently remove essential narrative content. Show every AI-proposed edit and allow creator approval/undo.
- **Safe-area layout:** reposition captions, titles, logos, and call-to-action elements away from platform interface overlays; keep text readable and within title/action safe zones.
- **Audio continuity:** preserve dialogue intelligibility, music, effects, loudness intent, and sync when a rendition is trimmed or reframed. Do not stretch audio unnaturally.
- **Caption localization:** support per-platform subtitle placement, line length, font sizing, language variants, and optional burned-in captions or separate subtitle files.
- **Quality-aware export:** validate dimensions, aspect ratio, frame rate, codec/container, audio stream, duration, file integrity, and playback before marking an export successful.
- **Versioning and provenance:** store source/master ID, rendition profile version, edit-decision list, crop tracks, caption/audio versions, export settings, and checksums. Each rendition remains editable and reproducible.
- **Batch and retry safety:** one failed destination export must not corrupt successful renditions or the source project; retries are idempotent and report per-output status.
- **Rights and platform policy:** only adapt content the creator owns or is authorized to use; provide a review step for music, footage, logos, and platform-specific publishing restrictions.

### Acceptance tests before closing this feature

- Produce one real source video and create separate TikTok, YouTube landscape, YouTube Shorts, and Facebook renditions from that same project.
- Verify each output's actual dimensions, aspect ratio, duration, codec/container, audio/video sync, playback integrity, and safe-area layout.
- Test portrait and landscape sources, multiple subjects, moving subjects, fast cuts, text overlays, low-confidence tracking, and shots where automatic crop would lose essential content.
- Confirm the master is byte-identical before and after adaptation and every rendition has an independent editable timeline/version.
- Confirm creator edits, undo, re-export, retry after failure, and one-destination failure isolation.
- Perform practical playback and visual review on Android and supported desktop/mobile browsers; platform upload validation remains a separate step and must not be claimed unless actually performed.
- Record test media, expected/actual results, failures, and unresolved cases. The feature remains open until all mandatory acceptance criteria pass.

### Delivery checklist

- [ ] Define and version platform rendition profiles from current official platform specifications.
- [ ] Implement non-destructive project/rendition data contracts and edit-decision lists.
- [ ] Implement subject-aware tracking and shot-aware automatic reframing with confidence-based review.
- [ ] Implement timeline adaptation, safe-area layout, caption and audio adaptation.
- [ ] Implement independent render/export workers, validation, retries, and per-rendition status.
- [ ] Add automated unit, integration, media-integrity, and regression tests.
- [ ] Run real-media acceptance tests and Android/device playback review.
- [ ] Obtain creator acceptance before marking the feature complete.

### Implemented development slice: FFmpeg rendition renderer

The development branch now includes `server/core/video-renderer.mjs`, a single-output
FFmpeg/FFprobe rendering primitive. It probes source metadata, verifies source
audio, creates a deterministic crop based on the selected rendition profile and
focal point, renders to a distinct temporary MP4 path, validates output dimensions,
audio presence and duration, calculates SHA-256 checksums, and only then atomically
publishes the rendition to a new destination path. It refuses source/output path
identity and existing output destinations.

Automated unit tests use a controlled fake process runner and synthetic file bytes
for orchestration, validation, source immutability, and failure cleanup. A separate
CI smoke test installs real FFmpeg/FFprobe, creates a synthetic audiovisual master,
and encodes four MP4 renditions (TikTok vertical, YouTube Shorts, YouTube landscape,
and Facebook square). FFprobe validates each encoded file's dimensions, audio, and
duration, and the test verifies the master remains byte-identical. This proves
real codec execution for synthetic media in CI; it does **not** prove visual crop
quality, platform compliance, creator-media behavior, or Android playback. The worker is not connected to an API,
durable queue, storage, authorization, quotas, or a deployed compute host. This
remains a development-only implementation slice; the feature stays open.
\n

### Multi-platform batch execution slice

- [x] Add bounded sequential orchestration for independent platform renditions from one immutable master.
- [x] Continue later target renders when one target fails and return per-target outcomes.
- [x] Reject duplicate destinations and verify the source master hash before and after each render.
- [ ] Run the new batch unit tests and real-media batch integration test in CI.
- [ ] Connect the batch runner to authenticated generation-job creation, durable leases, private storage, and owner/user quotas.
- [ ] Add subject-aware tracking, shot-aware reframing, safe-area/caption/audio adaptation, and creator-editable timelines.
- [ ] Validate actual playback and editing on Android, iPhone, tablet, and desktop browsers.

The batch runner is not a production worker and does not claim AI tracking or
platform publishing. The source master remains immutable; each output is a
separate rendition asset.


### Durable rendition job queue slice

- [x] Add a private PostgreSQL queue schema for video rendition jobs (migration file only; not applied to Supabase or production).
- [x] Enforce owner-scoped source object paths, source bucket allowlist, SHA-256 validation, and bounded platform targets.
- [x] Enqueue idempotently and reject reuse of one client request ID with different job input.
- [x] Claim with `FOR UPDATE SKIP LOCKED`, bounded worker batches, and random lease tokens.
- [x] Renew active leases; reject completion/failure from expired or replaced leases.
- [x] Add capped retry/backoff, dead-lettering for exhausted leases, owner-only status reads, and pending-only owner cancellation.
- [ ] Pass the real PostgreSQL queue integration suite on the latest branch head.
- [ ] Implement and deploy a least-privilege worker that downloads private source objects, runs FFmpeg, writes renditions to private Storage, and records output manifests.
- [ ] Add authenticated API routes, per-user quotas, audit events, worker monitoring, and operational recovery.
- [ ] Test actual creator videos, visual crop quality, Android playback, and editing/re-export flows.

The queue adapter is backend infrastructure only. It is not connected to an API
route or a running worker and has not processed user media. No production schema,
credentials, buckets, or deployments were changed.


### One-job video worker orchestration slice

- [x] Add a one-job processor that consumes the durable queue lease.
- [x] Download through an injected Storage adapter and verify source SHA-256 before rendering.
- [x] Render independent target files, upload each as a new non-upserted object, and persist an output manifest.
- [x] Renew leases during work; stop publishing when the lease is lost.
- [x] Preserve successful outputs when another rendition upload fails and record partial completion.
- [x] Remove uploaded objects when completion cannot be committed.
- [x] Add worker unit tests and a real-FFmpeg worker-to-fake-Storage integration smoke test; latest result pending.
- [ ] Implement the production private Storage adapter and provision a private output bucket after review.
- [ ] Deploy a least-privilege worker with quotas, monitoring, retries and operational controls.
- [ ] Validate creator media, visual framing, Android playback and edit/re-export flows.

The worker is an isolated development processor. It has not accessed NEXORA
Storage, processed user media, or been deployed.


### Static publishing boundary hardening

- [x] Change the GitHub Pages workflow to upload only the isolated `dist/` web artifact instead of the entire repository.
- [x] Add `server/` to the static build's forbidden source directories.
- [x] Extend the Pages build check to assert that the deployment workflow uses the isolated builder and `dist` artifact.
- [ ] Verify this hardened Pages build check on the current PR head.
- [ ] Do not merge or deploy the PR without explicit user approval.

This is a branch-only workflow change. It does not alter the current production
Pages workflow until the PR is merged.


## Photorealistic artist-style music-video production

A music video generated from a creator's authorized song and personal reference photos must be directed as a complete live-action-style music-video production. It must not default to a static portrait, a talking-head animation, a single virtual stage, or one repeated background. The creative target is the visual language and production variety of a professionally directed artist music video, while remaining original and not copying a specific existing video.

### Creative direction and scene coverage

- **Treatment before generation:** analyze the song structure, lyrics, mood, tempo, genre, and emotional progression; propose a coherent visual concept, narrative, locations, wardrobe, color palette, shot list, and scene-to-lyric mapping. Let the creator approve or edit the treatment.
- **Multiple real-world-style locations:** plan varied interior and exterior locations appropriate to the song (for example streets, rooftops, nature, rooms, roads, architectural spaces, performance spaces, and story locations). A stage or studio may be one scene, never the automatic setting for the entire clip.
- **Artist performance plus narrative:** combine performance shots of the creator singing with acted story scenes, establishing shots, close-ups, moving camera shots, environmental details, transitions, and visual metaphors. The balance is selected by the treatment and song, not fixed to continuous lip-sync.
- **Cinematic shot grammar:** use deliberate wide, medium, close-up, tracking, dolly, handheld-style, crane/drone-style and insert shots where appropriate; maintain spatial continuity, motivated camera movement, coherent eyelines, natural lighting, believable shadows/reflections, and intentional editing rhythm.
- **Identity continuity:** use creator-provided photos and consented voice assets to preserve the creator's recognizable identity across scenes, outfits, lighting, camera angles, and generated shots. Do not silently alter facial identity or body appearance between shots.
- **Performance realism:** generate natural singing gestures, breathing, facial micro-expressions, eye focus, body movement, and accurate lip-sync where the creator is visibly singing. Avoid lip-sync in shots where the artist is not meant to sing.
- **Photorealism gate:** prioritize physically plausible motion, anatomy, skin texture, hair, fabric, lighting, contact, reflections, depth, and camera behavior. Detect common synthesis defects (identity drift, face/hand deformation, flicker, warped backgrounds, inconsistent objects, temporal jitter, unnatural mouth/teeth, and broken physics). Flag, regenerate, or route failed shots for creator review; never mark a clip complete just because rendering finished.
- **Editing and finishing:** assemble a coherent multi-scene edit with intentional pacing, color grading, sound synchronization, transitions, titles/credits if requested, and platform-specific framing. Preserve the original song and master assets; every scene and edit remains replaceable.
- **Originality and rights:** use only creator-authorized likeness/voice and rights-cleared locations, footage, samples, and assets. Aim for the quality conventions of professional music videos, not imitation of a named artist's identity, signature video, or protected footage.

### Creator controls and outputs

- Creator can choose narrative-led, performance-led, or balanced direction; locations and wardrobe themes; visual mood; scene count; realism target; and whether their likeness appears in every scene or selected scenes.
- Provide storyboard/contact-sheet review before expensive full-resolution rendering, then per-scene regeneration and timeline editing.
- Export a full-length master plus independent platform versions (YouTube landscape, TikTok/Shorts/Reels vertical, and other selected placements), trailers/teasers, clean version, and instrumental/alternate versions when requested.
- Keep an immutable original song, original video master, scene source assets, edit-decision list, project versions, and checksums.

### Acceptance tests before closing artist music-video production

- Produce at least one complete original music video using a consenting creator's supplied reference photos and an authorized original song; test multiple locations and both narrative and performance scenes, not a single-stage montage.
- Review the complete clip shot by shot for photorealism, identity consistency, natural motion, scene continuity, lighting, anatomy, object permanence, and visual defects; document failures and regeneration results.
- Validate lip-sync against the actual vocal track in singing shots and verify deliberate absence of lip-sync in non-performance shots.
- Confirm the final edit follows song sections and lyrical/emotional beats, with coherent pacing and professional finishing.
- Export and validate the full master and independent vertical/landscape versions; check dimensions, codec, duration, audio sync, playback, and safe areas.
- Test creator edits, scene replacement, re-render, version rollback, and preservation of the original song/photo/video assets.
- Perform practical review on Android and supported desktop/mobile browsers. Do not claim YouTube/TikTok/Facebook/Instagram upload success unless upload validation was actually performed.

### Delivery checklist

- [ ] Implement song-aware treatment, narrative planning, shot lists, and storyboard approval.
- [ ] Implement multi-location scene generation and continuity management.
- [ ] Implement consented creator likeness conditioning and identity consistency.
- [ ] Implement realistic performance generation and measurable lip-sync validation.
- [ ] Implement photorealism defect evaluation, shot rejection, and regeneration workflow.
- [ ] Implement editable multi-scene timeline, color finishing, and platform-specific exports.
- [ ] Produce and review a real complete creator music video and pass all acceptance tests above.

This feature is **specified, not implemented or validated**. No production music-video generator is currently registered or deployed. It remains open until a complete real creator music video passes the acceptance tests.


## Artist audience analytics for songs and music videos

Every released song and music video must have an artist-facing analytics dashboard in NEXORA. The dashboard distinguishes actual plays/views from unique listeners/viewers and must never present an estimate as a verified person count.

### Core performance metrics

- Total valid plays and views, unique listeners/viewers where measurable, repeat plays, and returning audience.
- Listening/viewing time, average consumption duration, completion rate, early drop-off points, and retention curve.
- Engagement: likes/reactions, comments, shares, saves, follows/subscriptions, profile visits, and clicks where the source platform provides those metrics.
- Discovery: traffic sources, search/discovery/referral, embedded playback, campaign attribution, and platform/device breakdown where available.
- Geography and audience segments only at aggregate levels and subject to minimum cohort thresholds; never expose sensitive inferred attributes.
- Performance over selectable periods, comparisons between releases, and trend charts with metric definitions and data freshness timestamps.

### What the artist can see about individual people

- For NEXORA-hosted playback, show named accounts only for interactions or audience activity that the person’s privacy settings and the platform’s disclosed product rules explicitly permit. Examples include public comments, reactions, follows, or an explicit opt-in fan activity feature.
- Do not create a hidden list of everyone who listened to a song or watched a video. Do not expose private listening/viewing history, online status, precise location, or personal identity without a clear user-facing consent and lawful product basis.
- For YouTube, TikTok, Facebook, Instagram, and other external platforms, display only the aggregate or account-level analytics those platforms officially provide to the connected account. Do not claim NEXORA can identify individual viewers/listeners when the platform does not provide that information.
- Clearly label unavailable metrics, estimated values, sampled data, delayed reporting, and differences between platform definitions. Never fabricate people, views, or engagement.

### Data architecture and safeguards

- Record first-party playback events with consent-aware pseudonymous identifiers, deduplication, bot/invalid-traffic filtering, retention limits, and auditable metric definitions.
- Keep raw event access restricted; expose only the minimum aggregate data needed for artist dashboards.
- Apply aggregation thresholds to small cohorts, rate limits, access controls, export controls, and deletion/retention policies.
- Separate first-party NEXORA metrics from imported third-party platform metrics; preserve source, collection time, API version, attribution window, and metric definition.
- Integrate external accounts only through official supported authorization and APIs, with revocation and token protection. No scraping or credential collection.
- Provide an artist export/report and a clear explanation of what is measured versus unavailable.

### Acceptance tests before closing artist analytics

- Verify unique listener/viewer counts separately from total plays/views using controlled test accounts and repeated playback.
- Verify deduplication, bot filtering, retention calculations, completion/drop-off calculations, time windows, and timezone boundaries against known test events.
- Verify permissions: a creator cannot see private viewer identities or another creator's analytics; named activity appears only when explicitly permitted.
- Verify external platform dashboards show only metrics returned by official APIs and correctly label unavailable identity-level data.
- Verify revocation, deletion/retention, aggregation thresholds, audit logging, and export permissions.
- Compare dashboard totals with controlled source events and document known discrepancies and reporting delays.
- Test responsive dashboard behavior on Android and desktop browsers.

### Delivery checklist

- [ ] Implement first-party event collection, consent, deduplication, and invalid-traffic filtering.
- [ ] Implement artist dashboards for songs and music videos with unique/total counts, retention, engagement, sources, and time filters.
- [ ] Implement privacy-safe named activity limited to explicitly permitted interactions; no covert viewer/listener lists.
- [ ] Integrate official external-platform analytics where supported and document each API's metric limits.
- [ ] Implement exports, data freshness, metric definitions, retention, deletion, and access audits.
- [ ] Pass controlled analytics, privacy, security, and Android usability acceptance tests.

This analytics feature is **specified, not implemented or validated**. No claim is made that NEXORA can currently identify individual listeners/viewers or retrieve external-platform analytics. It remains open until the first-party dashboard and supported official integrations pass the acceptance tests.


### Development implementation slice: privacy-safe analytics aggregation contract

- Added `server/core/artist-analytics.mjs` as a pure validation and aggregation boundary for consented, normalized first-party playback sessions.
- It requires pseudonymous SHA-256 actor/session hashes, explicit consent, a trusted traffic-quality state, bounded duration values, and a single asset/media type per report.
- It deduplicates event IDs and playback session IDs, excludes invalid or pending traffic, computes total valid sessions, threshold-suppressed unique audience counts, average consumed duration, and completion rate.
- The returned report contains aggregate metrics only; it does not return actor hashes or a list of listeners/viewers. Analytics request authorization is owner-scoped at the contract boundary.
- Added focused Node tests for deduplication, quality filtering, privacy threshold suppression, empty reports, validation, mixed-asset isolation, and owner authorization.

This is a tested-in-source development contract only. It is **not** connected to playback event collection, consent UI, persistent storage, authenticated HTTP routes, scheduled aggregation, artist dashboard, exports, deletion/retention controls, or official external-platform APIs. The test file has been added to the repository but its CI result is pending; no live database or production data was changed.


## Original creator content studio, video design, audience growth, and monetization

NEXORA AI must provide an end-to-end creator studio that helps an individual build an original content identity, produce complete video-led content, grow their accounts across supported platforms, and develop sustainable income streams. This is a production workflow, not merely a text prompt generator or a scheduler.

### 1. Content strategy and creator identity

- Build a creator profile and a consistent content identity: topics/niche, audience, language and dialect, tone, visual identity, recurring formats, goals, and boundaries.
- Generate content calendars, series concepts, episode plans, hooks, scripts, captions, calls to action, titles, descriptions, hashtags, and thumbnail concepts.
- Support Arabic and Algerian dialect alongside other languages; allow the creator to edit every generated item.
- Suggest ideas from the creator's own interests, audience feedback, public trends, and platform-appropriate research. Clearly distinguish sourced trends from original proposals.
- Maintain continuity across a creator's series without repeating the same idea, script, scenes, or visual treatment unnecessarily.

### 2. Full video design and production

For each content idea, the studio must be able to design and produce a complete video, not just attach text to a still image.

- Pre-production: creative brief, script, scene breakdown, shot list, storyboard/contact sheet, locations, props, wardrobe, visual references, narration/dialogue, music and sound plan.
- Visual design: scene composition, camera framing and movement, lighting, color palette, transitions, graphics, motion titles, subtitles, overlays, and thumbnail/cover design.
- Production: combine creator-uploaded footage/photos/voice with original generated visuals, animation, narration, voice-over, music and sound effects where rights and consent allow.
- Editing: multi-track editable timeline for video, audio, voice, music, captions and graphics; trim/reorder/replace scenes, adjust pacing, transitions, color, volume and subtitles; undo and version history.
- Quality review: inspect identity consistency, motion, anatomy, lip-sync where relevant, audio clarity, subtitle timing, spelling, visual artifacts, rights and platform safe areas. Flag uncertain or failed scenes for creator review or regeneration.
- The creator can choose a format: face-to-camera, documentary, tutorial, explainer, storytelling, comedy, review, product showcase, educational series, music-led edit, animation, or a mixed format. Do not force every video into the same template.
- Preserve source footage and the master project; all exports are separate editable renditions.

### 3. Platform-specific adaptation and publishing packages

From one approved master, prepare separate versions for TikTok, YouTube long-form, YouTube Shorts, Instagram Reels/Stories/feed, Facebook Reels/feed, and other supported platforms.

- Adapt aspect ratio, framing, scene pacing, duration, title/thumbnail, caption length, subtitles, safe areas, overlays, and audio according to each platform's current supported specifications.
- Do not merely crop the same video: use shot-aware reframing, subject tracking where reliable, alternative cuts and creator-approved timeline changes.
- Produce a per-platform package: video file, cover/thumbnail, title, description, caption, hashtags, subtitles, and suggested publishing time.
- Keep each platform rendition separately editable and preserve the original master.
- Publishing and scheduling must use official platform APIs and permissions where available. If an API does not permit a requested action, provide a clear manual export/posting workflow rather than scraping or asking for passwords.

### 4. Account growth and promotion assistant

- Connect creator-owned accounts only through official OAuth/authorization flows, with visible permissions, token protection, and revocation.
- Audit public profile presentation and provide actionable suggestions for bio, profile image, links, playlists, pinned content, consistency, and audience clarity.
- Build growth plans by platform: content pillars, posting cadence, series strategy, community interaction, collaborations, and experiments.
- Analyze only available first-party and official platform analytics. Compare reach, unique viewers where available, watch time, retention, completion, follows, profile visits, shares, saves, clicks and conversions.
- Recommend what to repeat, improve, test or stop based on measured results; explain sample size, attribution limits and delayed data.
- Create campaign briefs and promotional creative variants. Distinguish organic growth from paid promotion.
- Never purchase followers, likes, comments, views, or engagement; never automate spam, fake accounts, deceptive engagement, or policy evasion.
- Paid ads require explicit user approval of platform, audience, budget, duration and creative before any spend or launch. Default is no spending.

### 5. Originality, rights, and truthful claims

- Generate new scripts, scene concepts, graphics and edits from the creator's brief; do not copy another creator's protected work or imitate a named living creator's distinctive style.
- Run available text and media similarity checks against accessible reference corpora and the creator's own previous work; flag close matches and offer alternatives.
- Provide an originality/provenance report describing checks performed, sources checked, timestamps, and limitations.
- Never promise that content has never appeared anywhere or is guaranteed unique worldwide. Similarity tools cannot search every private, unpublished, or newly uploaded work.
- Track licenses, creator permissions, voice/likeness consent, music/footage rights, AI-generated asset provenance, and platform disclosure requirements.
- Do not promise virality, follower counts, monetization approval, or income. Explain eligibility rules and uncertainty; never represent estimated revenue as actual earnings.

### 6. Monetization and income planning

- Explain and track eligibility for platform monetization programs using official current account data and published rules where available.
- Identify possible revenue streams: platform revenue sharing, sponsorships, affiliate links, products/services, memberships, subscriptions, digital products, and creator-owned services.
- Create sponsorship media kits, rate-card drafts, campaign proposals, affiliate disclosure text, product videos, landing-page content, and performance reports.
- Track actual income, expenses, campaign spend, affiliate conversions and payout status only when connected data or user-entered records support it. Separate confirmed income from estimates and forecasts.
- Provide a practical growth-to-income plan with milestones, experiments, cost limits and a no-spend default. Never guarantee earnings.

### 7. Creator controls and workflow

The creator must be able to review and approve each stage: idea -> script -> storyboard -> scene assets -> rough cut -> final master -> platform versions -> scheduled post/campaign. No public posting, account changes, paid promotion or spend without explicit approval. Provide editable drafts, regenerate individual scenes/assets, compare versions, restore prior versions, and export originals.

### 8. Acceptance tests before closing this feature

- Produce multiple complete original video formats from a creator brief, including at least one narrative video and one educational/tutorial or explainer video.
- Verify each video includes an editable script, storyboard, scenes, sound, captions, cover and final rendered video.
- Verify the creator can replace a scene, edit the timeline, undo, re-render, and export without altering the master source.
- Produce separate platform-ready renditions and verify dimensions, duration, audio, subtitle timing, safe areas, thumbnails and playback on Android and desktop/mobile browsers.
- Run originality/similarity checks and verify the report states exactly what was checked and does not claim universal uniqueness.
- Verify connected-account authorization, token revocation, least-privilege permissions, and official API restrictions.
- Verify analytics against controlled test data; distinguish organic reach, paid reach, estimated metrics and confirmed metrics.
- Verify no paid campaign or public post can launch without explicit approval; verify spend limits and a default zero-spend state.
- Verify monetization eligibility and income statements use official or user-provided evidence, with no fabricated payouts or guaranteed revenue.
- Test creator workflow accessibility, Arabic RTL, mobile usability, privacy, security, rights/provenance and recovery.

### 9. Delivery status

This section defines the target product and acceptance criteria only. It does not assert that a complete content studio, owned video generation model, publishing integrations, account-growth automation, or monetization engine currently exists. Each capability remains open until implemented and tested with real creator content and authorized platform accounts.


## Customer link promotion service across supported platforms

NEXORA's promotion service must support promotion requests from ordinary customers, not only the platform owner or the creator's own accounts. A customer may submit a destination URL and request a campaign to promote that destination across selected supported social platforms.

### Supported destination types

- Public social profiles and pages: TikTok, Facebook, Instagram, YouTube, and other supported networks.
- Individual public posts, videos, reels, channels, playlists and creator pages.
- Public websites, product/service pages, online stores, apps and landing pages, subject to destination safety and each advertising platform's rules.
- A URL is a campaign destination, not proof that NEXORA owns or controls the destination account. The requester must confirm authorization to promote it.

### Customer campaign workflow

1. Customer submits the exact destination URL. NEXORA validates URL syntax, resolves redirects safely, checks for malware/phishing indicators and records the final destination without collecting destination passwords.
2. Customer chooses campaign objective: profile visits, video views, reach/awareness, website visits, app installs, leads, messages or sales where measurable and supported.
3. NEXORA identifies compatible platforms and available promotion methods for the URL/objective. It explains unsupported platforms, restricted formats, API limitations and any required account ownership/authorization.
4. Generate platform-specific promotional concepts and creatives: short promo videos, alternate edits, images, copy, captions, titles, thumbnails, calls to action and tracking links. Keep all creatives editable and obtain customer approval.
5. Show a clear campaign proposal per platform: destination, audience settings, placements, creative preview, schedule, duration, estimated reach only when supported by reliable platform data, budget, fees, tracking plan and limitations.
6. Customer explicitly approves the final creatives, platforms, audience, schedule, total budget and any NEXORA service fee before launch. Default campaign spend is zero and no campaign starts automatically.
7. Launch only through official platform advertising/publishing APIs and properly authorized ad accounts. Where an API or ad product is unavailable, provide a transparent manual handoff or an approved alternative; never scrape, bypass restrictions or promise universal placement.
8. Track delivery, spend, reach, impressions, clicks, destination visits, conversions and outcomes where the relevant platform and tracking consent allow. Separate reported platform metrics from NEXORA link analytics and label attribution gaps.
9. Provide campaign pause, resume, cancellation, budget cap, end date, receipts and final report. Notify the customer of rejected ads, policy restrictions, payment issues or delivery failures.

### Safety, authorization and anti-abuse rules

- Require the requester to confirm they have rights and permission to promote the destination and its content.
- Block or escalate malicious, deceptive, impersonation, counterfeit, illegal, prohibited or otherwise policy-violating destinations and creatives.
- Do not promote stolen accounts, scams, fake engagement, spam, misleading offers or prohibited goods/services.
- Never ask for social account passwords or OTPs. Use official OAuth and advertising account authorization only.
- Never guarantee followers, views, sales, virality, monetization or a specific return on ad spend.
- No payment capture, paid campaign launch or budget increase without explicit confirmation and a clear price breakdown.
- Respect ad disclosure, privacy, consent, regional legal requirements and platform-specific ad policies.

### Acceptance tests before closing this service

- Submit and validate different destination types: profile, video, channel, post, website and product landing page.
- Verify malformed URLs, redirect loops, private destinations, malicious destinations and unsupported platforms are rejected or clearly escalated.
- Verify customer authorization and separation: one customer cannot view or control another customer's campaign or analytics.
- Verify creatives are tailored to each selected platform and link to the exact approved destination.
- Verify preview and approval gates prevent any public post or paid spend before customer approval.
- Verify spend caps, schedule, pause/cancel, failed campaign handling, receipts and reporting against controlled test campaigns.
- Verify metrics preserve their source and attribution definition and do not invent unavailable data.
- Test official API availability and document manual handoff where an API cannot perform the requested action.
- Test Arabic RTL and mobile usability on Android, plus desktop/mobile browsers.

This is a specified capability, not yet a deployed advertising service. A customer can request promotion of any eligible, safe, authorized URL, but NEXORA cannot promise that every platform will accept every link or allow direct paid promotion. Actual placements depend on platform tools, destination eligibility, account authorization, regional availability and policy review.
