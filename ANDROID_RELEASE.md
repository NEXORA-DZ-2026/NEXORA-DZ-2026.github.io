# NEXORA Android release

- Application ID: `dz.nexora.app`
- Display name: `NEXORA`
- Website: https://nexora-dz-2026.github.io/
- Gradle module: `:android:app`
- Initial version: `1.0.0 (versionCode 1)`

## Build locally

Use JDK 17 and Gradle 8.9.

```bash
gradle :android:app:assembleDebug
gradle :android:app:bundleRelease
```

Debug APK: `android/app/build/outputs/apk/debug/app-debug.apk`

Release AAB: `android/app/build/outputs/bundle/release/app-release.aab`

## Sign release builds

Never commit a keystore or passwords. Configure these GitHub Actions repository secrets to produce a signed release AAB:

- `NEXORA_KEYSTORE_BASE64`: base64-encoded Android keystore
- `NEXORA_KEYSTORE_PASSWORD`
- `NEXORA_KEY_ALIAS`
- `NEXORA_KEY_PASSWORD`

Without all four secrets, the release AAB artifact is unsigned and cannot be uploaded to Google Play. Back up the keystore securely.

## Verify the website relationship (required for full Trusted Web Activity)

After creating the signing key, obtain its SHA-256 certificate fingerprint:

```bash
keytool -list -v -keystore nexora-upload.jks -alias YOUR_KEY_ALIAS
```

Publish `/.well-known/assetlinks.json` on the website using this structure, replacing the placeholder with the actual SHA-256 fingerprint:

```json
[
  {
    "relation": ["delegate_permission/common.handle_all_urls"],
    "target": {
      "namespace": "android_app",
      "package_name": "dz.nexora.app",
      "sha256_cert_fingerprints": ["REPLACE_WITH_REAL_SHA256_FINGERPRINT"]
    }
  }
]
```

Do not publish the placeholder. Until Digital Asset Links matches the signing certificate, Android Browser Helper falls back to a Custom Tab rather than a verified full-screen TWA.

## Store submission checklist

A store submission still needs the signed AAB, screenshots, feature graphic, privacy policy URL, support contact, content rating, data-safety disclosures, and completion of the applicable testing requirements. Review permissions and privacy disclosures against the production app before submission.
