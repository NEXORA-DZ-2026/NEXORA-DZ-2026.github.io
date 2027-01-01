#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIST_DIR="${ROOT_DIR}/dist"

rm -rf "${DIST_DIR}"
mkdir -p "${DIST_DIR}/assets"

# Publish only the browser application. Never publish repository metadata,
# Android sources, Supabase migrations/functions, or internal documentation.
required_files=(
  index.html
  track.html
  product-studio.html
  install.html
  404.html
  manifest.json
  sw.js
  icon.svg
  icon-192.png
  brand.svg
  robots.txt
  sitemap.xml
  _headers
)

for file in "${required_files[@]}"; do
  if [[ ! -f "${ROOT_DIR}/${file}" ]]; then
    echo "ERROR: required web asset is missing: ${file}" >&2
    exit 1
  fi
  cp "${ROOT_DIR}/${file}" "${DIST_DIR}/${file}"
done

if [[ -d "${ROOT_DIR}/assets" ]]; then
  cp -R "${ROOT_DIR}/assets/." "${DIST_DIR}/assets/"
fi

# Guard against accidentally publishing source/control directories.
for forbidden in .git .github android docs supabase scripts server; do
  if [[ -e "${DIST_DIR}/${forbidden}" ]]; then
    echo "ERROR: forbidden repository content found in Pages output: ${forbidden}" >&2
    exit 1
  fi
done

# Validate PWA entry points and service-worker precache targets.
grep -q 'rel="manifest"' "${DIST_DIR}/index.html" || {
  echo "ERROR: index.html does not link a web app manifest" >&2; exit 1;
}
grep -q 'serviceWorker.register' "${DIST_DIR}/index.html" || {
  echo "ERROR: index.html does not register a service worker" >&2; exit 1;
}
for file in index.html product-studio.html track.html manifest.json icon.svg icon-192.png; do
  [[ -s "${DIST_DIR}/${file}" ]] || {
    echo "ERROR: required PWA precache target missing or empty: ${file}" >&2; exit 1;
  }
done

echo "Cloudflare Pages output prepared at dist/"
find "${DIST_DIR}" -type f -printf '%P (%s bytes)\n' | sort
