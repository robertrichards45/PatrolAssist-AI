# PatrolAssist AI on Android (Galaxy Z Fold and other Android devices)

Every push that changes `mobile/` runs **Android build (APK)** on GitHub (`.github/workflows/android-build.yml`) and produces `PatrolAssist-AI-<version>.apk`. Builds go in `Desktop\App Builds\PatrolAssist AI (Android)\`.

**Install on the phone:**
1. Copy the APK to the phone (USB, Google Drive or email it to yourself), or download it on the phone.
2. Tap it. Android asks to allow installs from that app (Files, Chrome, etc.). Allow it once.
3. Tap **Install**. Updates install over the old version as long as they come from the same build pipeline.

The APK is signed with Android's debug key. That's fine for testing and sideloading. Publishing to Google Play needs a Play upload key, set up at release time.
