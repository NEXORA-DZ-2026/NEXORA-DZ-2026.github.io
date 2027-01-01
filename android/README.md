# NEXORA Android

Native Android WebView wrapper for the official NEXORA website.

## Test build
Pull requests changing Android files run a debug APK build. The `nexora-android-debug` artifact is temporary (14 days), for testing only, and is not a signed public release.

## App behavior and permissions
- JavaScript, DOM storage and cookies are enabled for NEXORA.
- File selection and camera capture use Android intents and a private FileProvider cache path.
- Location, camera and microphone permissions are requested only after requests from the official HTTPS NEXORA origin.
- WebView camera and microphone resources are allow-listed; other origins and unsupported resources are denied.
- The NEXORA website and its Supabase HTTPS endpoint remain in-app; other destinations open externally.
- Cleartext HTTP and mixed content are blocked.

## Signed public release
Never commit the signing keystore or passwords. Keep the permanent keystore backed up securely. Configure repository Actions secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`, then create a tag such as `android-v1.0.0`. Reuse the same signing key for every update.
