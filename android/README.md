# NEXORA Android

This folder contains the Android WebView application for the public NEXORA website.

## Build a test APK

The GitHub Actions workflow builds a debug APK when Android source changes are pushed or a pull request is opened. The test artifact is temporary (14 days) and is not the public distribution channel.

## Public installation for everyone

Public distribution uses GitHub Releases. A release APK is attached to a public release page, so anyone with the release link can download it; there is no per-user installation allowlist or fixed installer count in this workflow.

A stable Android release must be signed with a private signing key controlled by the repository owner. Never commit the keystore or its passwords to the repository.

### One-time owner setup

1. Generate a private Android upload/signing keystore on a trusted computer:
   `keytool -genkeypair -v -keystore nexora-release.jks -alias nexora -keyalg RSA -keysize 2048 -validity 10000`
2. Keep a secure offline backup of `nexora-release.jks`. Losing it can prevent future APK updates from installing over earlier versions.
3. Base64-encode the keystore file and add these four GitHub Actions repository secrets under **Settings → Secrets and variables → Actions**:
   - `ANDROID_KEYSTORE_BASE64`
   - `ANDROID_KEYSTORE_PASSWORD`
   - `ANDROID_KEY_ALIAS`
   - `ANDROID_KEY_PASSWORD`
4. Create and push a version tag such as `android-v1.0.0`. The workflow builds a signed APK and publishes it as a public GitHub Release.

Only repository owners/authorized administrators should manage these secrets and create release tags. The Android app does not grant administrator access to installers; application-level owner permissions remain managed by the existing NEXORA backend and are not changed by this Android wrapper.

## App behavior

- Opens the official NEXORA website inside Android WebView.
- Allows JavaScript, local storage, cookies, and website file uploads.
- Requests Android location permission only when the NEXORA website requests geolocation.
- Keeps the NEXORA website and Supabase HTTPS endpoints inside the app; other links open in the external browser.
- Blocks cleartext HTTP and mixed content.
