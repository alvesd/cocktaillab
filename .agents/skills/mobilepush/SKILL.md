---
name: mobilepush
description: >
  Ship the CocktailLab Expo mobile app (`mobile/`, `us.alves.cocktaillab`) to
  Apple TestFlight (App ID `6846775985`) and Google Play Internal Testing
  (`4973827416803808558`) using a zero-membership local build & direct store
  upload flow (`eas build --local` + `xcrun altool` + `fastlane supply`).
  Trigger on: "mobilepush", "/mobilepush", "ship the mobile app",
  "build ios/android", "push to testflight", or "push to play store". NOT for
  web deploys — that is `prodpush`.
---

# MobilePush — CocktailLab Expo App (Zero-Queue Local Builds & Direct Store Uploads)

Ships `mobile/` (`us.alves.cocktaillab`, EAS project `03d7903f-e32c-435e-ba5e-eaa37488f95d`) to Apple TestFlight and Google Play Internal Testing **without paying for an EAS plan** and without waiting in free-tier cloud queues.

## How the Zero-Membership Flow Works

- **Builds (`mobile/scripts/build-local.sh`):** Runs `eas build --local` right on this Mac with `EAS_SKIP_AUTO_FINGERPRINT=1`. Uses EAS only for free credential storage and `appVersionSource: "remote"` (`autoIncrement: true` on `buildNumber` / `versionCode`) — **0 cloud build minutes, 0 queue**.
- **iOS Submit (`mobile/scripts/submit-ios-altool.sh`):** Uploads `mobile/cocktaillab-ios.ipa` directly to Apple TestFlight via `xcrun altool --upload-app` (~3s, bypasses EAS Submit's free-tier queue).
- **Android Submit (`mobile/scripts/submit-android-play.sh`):** Verifies `mobile/cocktaillab-release.aab` (`BundleConfig.pb`) and uploads directly to Play Internal (`4973827416803808558`) via `fastlane supply` when `mobile/credentials/android/play-service-account.json` is present (or outputs the verified `.aab` path for Play Console upload).
- **Local macOS prerequisites:** Xcode (`xcodebuild` / `xcrun altool`), CocoaPods (`/opt/homebrew/bin/pod`), OpenJDK 17 (`brew --prefix openjdk@17`), Android SDK (`~/Library/Android/sdk`), and `~/.appstoreconnect/asc.env` + `~/.appstoreconnect/private_keys/AuthKey_<ASC_KEY_ID>.p8`.

## Native Build vs OTA Decision

- **Native build REQUIRED** when `mobile/app.json` (`plugins`, `ios`/`android` config, permissions, icons/splash, `version`), `mobile/eas.json`, Expo/React Native SDK versions, or any native dependency in `mobile/package.json` changed, OR when a fresh TestFlight / Play Store Internal binary is requested.
- **OTA update (`eas update`)** only applies to pure JS/TS changes under `mobile/src/` or `mobile/App.tsx` if `expo-updates` is configured on an already-compatible native binary.

## Step 1 — Preflight & Git Hygiene

Never ship unverified mobile code:

```bash
set -eo pipefail
(cd mobile && npm run typecheck && npm test)
git worktree list
git status -sb
```

**Secret hygiene:** Never read, print, or commit `~/.appstoreconnect/asc.env`, `*.p8`, `*.jks`, `*.keystore`, `*.p12`, `credentials.json`, `play-service-account.json`, `*.aab`, or `*.ipa`.

## Step 2 — Local iOS Build & Direct TestFlight Upload (Zero Queue)

```bash
cd mobile
npm run build:ios      # runs EAS_SKIP_AUTO_FINGERPRINT=1 eas build --platform ios --profile production --local --output ./cocktaillab-ios.ipa
npm run submit:ios     # uploads ./cocktaillab-ios.ipa directly via xcrun altool (~3s)
```

Verify the IPA uploaded cleanly (`No errors uploading` from `altool`) and check TestFlight (`6846775985`) processing if needed. Cloud fallback (`npm run build:ios:cloud`) is available only if explicitly requested.

## Step 3 — Local Android `.aab` Build & Play Internal Submit (Zero Queue)

```bash
cd mobile
npm run build:android  # runs EAS_SKIP_AUTO_FINGERPRINT=1 eas build --platform android --profile production --local --output ./cocktaillab-release.aab
npm run submit:android # uploads via fastlane supply if play-service-account.json exists, or validates AAB for Play Console
```

Verify bundle integrity and signing cert:

```bash
ls -lh mobile/cocktaillab-release.aab
unzip -l mobile/cocktaillab-release.aab | grep -E 'BundleConfig\.pb|base/manifest/AndroidManifest\.xml'
"$(brew --prefix openjdk@17)/bin/keytool" -printcert -jarfile mobile/cocktaillab-release.aab | grep -E 'Owner:|SHA256:'
```

Cloud fallback (`npm run build:android:cloud`) is available only if explicitly requested.

## Step 4 — Verify & Report

Confirm `git status -sb` stays clean (`cocktaillab-ios.ipa` and `cocktaillab-release.aab` stay gitignored), and report test/typecheck pass counts, iOS `version` + `buildNumber` + TestFlight upload status, and Android `version` + `versionCode` + `.aab` size/Play Internal status.
