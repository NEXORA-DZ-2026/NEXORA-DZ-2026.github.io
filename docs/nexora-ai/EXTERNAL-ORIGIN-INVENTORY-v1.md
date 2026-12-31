# NEXORA External-Origin Inventory v1

**Evidence:** GitHub Actions run 8, commit `7eaf2e2fc6af54b2fcadd2ba68f56d6e8d97ebb6`, completed successfully on 2026-12-31.  
**Method:** static scan of source/configuration files. 25 unique URL origins were reported. This is not a runtime network capture and is not a complete infrastructure audit.

## Findings

| Origin | Source locations | Classification | Disposition |
|---|---|---|---|
| `nexora-dz-2026.github.io` | web metadata, sitemap, Android manifest, workflows, Edge Functions | Current public web origin | Replace only after NEXORA-controlled domain and host are ready; remove hard-coded references through environment/build configuration |
| `axobukkkzamsejlemzhn.supabase.co` | web app, tracking page | Hosted backend URL | High-priority portability project: API abstraction, auth/database/storage export and restore rehearsals |
| `api.openai.com` | AI chat and image Edge Functions | External AI inference | Replace with private inference only after model/runtime acceptance; no production shutdown before parity |
| `cdn.jsdelivr.net`, `unpkg.com`, `esm.sh` | web app and server function | Third-party package delivery/import | Vendor and pin approved dependencies or bundle them in reproducible builds after license/security review |
| `pagead2.googlesyndication.com` | web app | Advertising | Optional business integration; remove if owner elects not to use it |
| `fcm.googleapis.com`, `oauth2.googleapis.com`, `www.googleapis.com`, `www.gstatic.com` | push function and web app | Push delivery / Google platform assets | Design NEXORA notification contracts and adapter; mobile push delivery may retain unavoidable platform transport |
| `api.jamendo.com` | web app | Music catalogue/API | Review licensing and source rights; replace or remove if not compatible with NEXORA ownership policy |
| `api.mymemory.translated.net` | web app | Translation API | Replace with NEXORA-controlled translation workflow/model after quality and resource tests |
| `ipwho.is` | web app | IP geolocation | Remove or replace with opt-in/location-permission-based approach where possible |
| `i.ytimg.com`, `www.youtube.com`, `www.youtube-nocookie.com` | web app | External video/media embedding | Keep only where user-selected external content is intentionally supported; do not treat external media as NEXORA-owned |
| `www.google.com` | web app | External Google service/link | Inspect individual call sites and remove nonessential calls |
| `www.openstreetmap.org` | web app | Mapping/link reference | Inspect map usage and select a portable map-data/rendering architecture; map data licensing/attribution still applies |
| `wa.me` | web app | External messaging link | Optional outbound link; not core platform functionality |
| `schemas.android.com`, `www.w3.org`, `schema.org`, `www.sitemaps.org` | Android/XML/web metadata | Standards namespaces and vocabulary identifiers | Not runtime service dependencies; retain required standards references |
| `127.0.0.1` | worker test | Local test fixture | Not an external production dependency |

## Highest-priority removal order

1. **Web delivery and domain:** eliminate the hard-coded GitHub Pages identity from metadata, Android links and deployment workflows after a controlled domain/host exists.
2. **Frontend package delivery:** remove runtime CDN imports by bundling pinned, license-reviewed dependencies into the build.
3. **Backend lock-in:** put business logic behind NEXORA API contracts, then rehearse portable auth, database and object-storage migration.
4. **AI and translation:** replace hosted inference/translation with a NEXORA-operated model runtime when hardware, license, quality and privacy gates pass.
5. **Optional integrations:** decide whether advertising, external catalogue APIs, IP geolocation, WhatsApp links and external video embeds are needed at all.
6. **Push and maps:** document unavoidable platform transports and make the business logic/data interfaces portable.

## Important limitations

- A static URL can be a schema namespace, a link, a test fixture, a media embed, or a real service call. The origin list alone does not determine runtime criticality.
- Dynamic URLs, SDK-internal endpoints, DNS, certificates, app-store signing, Android/Google platform services, Supabase dashboard operations, storage buckets, OAuth configuration, secrets and actual browser network traffic require separate audits.
- The inventory scanner deliberately prints only origins and file names, not URL paths, query strings or credentials.
- No provider has been removed. No DNS, production traffic, customer data, or running service has been changed.
