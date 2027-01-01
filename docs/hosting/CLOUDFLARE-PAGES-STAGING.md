# NEXORA — Cloudflare Pages staging

## Purpose

Prepare a separate preview deployment for the static NEXORA web/PWA application while the existing GitHub Pages URL remains the production-facing address.

This is a hosting preparation, not a migration of the backend and not proof of global-scale readiness.

## What is published

Cloudflare Pages must publish the generated `dist/` directory, not the repository root. The build script copies only the browser-facing files:

- `index.html`, `track.html`, `product-studio.html`, `install.html`, `404.html`
- `manifest.json`, `sw.js`, `icon.svg`, `icon-192.png`, `brand.svg`
- `robots.txt`, `sitemap.xml`, and the public `assets/` directory

It deliberately excludes GitHub workflows, Android source, Supabase migrations/functions, documentation, and build scripts.

## Cloudflare Pages project settings

After connecting the GitHub repository in the Cloudflare dashboard, use:

- Framework preset: **None**
- Production branch: **main** (do not switch the existing public URL or DNS)
- Build command: `bash scripts/build-cloudflare-pages.sh`
- Build output directory: `dist`
- Root directory: `/`
- Environment variables: none required for this static assembly step

The dedicated branch `hosting/cloudflare-pages-staging` is for safe preview validation. Do not change the Pages production branch to this staging branch. Do not add Supabase service-role keys, database passwords, signing secrets, or private API credentials to Pages variables or frontend files.

## Important backend boundary

The frontend still uses the existing Supabase project for authentication, database, storage, realtime and Edge Functions, and uses other external integrations. Cloudflare Pages hosts the static frontend only. No database, authentication, storage, realtime, push, or media-processing service is migrated by this setup.

## Pre-release validation checklist

1. Confirm the Pages build succeeds and publishes only `dist/`.
2. Open the generated preview URL on Android Chrome and desktop Chrome/Firefox/Safari where available.
3. Verify the landing page, sign-in, account recovery, social feed, messaging, media, delivery tracking, store pages, and owner-only screens.
4. Verify PWA install prompt, manifest icons, service-worker installation/update, offline shell, notification click routing, and deep links.
5. Verify all local asset URLs and the public tracking page.
6. Verify that Supabase Auth redirects/callback URLs and any origin allowlists explicitly accept the preview hostname. Do not change production allowlists until preview testing is planned.
7. Compare browser console/network failures against the current GitHub Pages deployment.
8. Keep the existing GitHub Pages site as rollback until all tests pass.

## Current status

- Build script and CI validation are committed on a separate staging branch.
- A GitHub PR is used for review; no merge has been made.
- Cloudflare account connection and preview deployment require the owner to authorize the GitHub/Cloudflare integration. This repository connection cannot be silently authorized from code.
- No custom domain, DNS record, production branch, or existing hosting configuration has been changed.
