---
name: mobilepush
description: >
  Ship the CocktailLab Expo mobile app (`mobile/`, `us.alves.cocktaillab`) to
  Apple TestFlight (App ID `6846775985`) and Google Play Internal Testing
  (`4973827416803808558`). Decides between native EAS cloud builds and OTA
  updates, enforces `EAS_SKIP_AUTO_FINGERPRINT=1` in the monorepo, downloads the
  production `.aab`, and verifies build & submission status. Trigger on:
  "mobilepush", "/mobilepush", "ship the mobile app", "build ios/android",
  "push to testflight", or "push to play store". NOT for web deploys — that is
  `prodpush`.
---

# MobilePush — CocktailLab Expo App (iOS TestFlight & Android Play Internal)

Ships `mobile/` (`us.alves.cocktaillab`, EAS project `03d7903f-e32c-435e-ba5e-eaa37488f95d`) to TestFlight and Google Play Internal Testing.

## App & Build Configuration

- **Bundle ID / Package:** `us.alves.cocktaillab`
- **EAS config (`mobile/eas.json`):** `appVersionSource: "remote"`, `production` profile sets `autoIncrement: true` for both platforms (`android.buildType: "app-bundle"`, `ios.image: "macos-sequoia-15.6-xcode-26.2"`).
- **Store targets:**
  - Apple TestFlight App Store Connect ID: `6846775985`
  - Google Play Console App ID: `4973827416803808558` (`track: "internal"`)
- **Monorepo requirement:** Always prefix EAS commands in `mobile/` with `EAS_SKIP_AUTO_FINGERPRINT=1` so monorepo root files do not trigger fingerprint errors/timeouts.

## Native Build vs OTA Decision

- **Native build REQUIRED** when `mobile/app.json` (`plugins`, `ios`/`android` config, permissions, icons/splash, `version`), `mobile/eas.json`, Expo/React Native SDK versions, or any native dependency in `mobile/package.json` changed, OR when a fresh TestFlight / Play Store Internal binary is requested.
- **OTA update (`eas update`)** is only sufficient when exclusively JS/TS under `mobile/src/` or `mobile/App.tsx` changed on an already-compatible native runtime (check whether `expo-updates` is configured before assuming OTA works).

## Step 1 — Preflight & Git Sync

Never ship uncommitted mobile code without verifying tests and TypeScript compilation first:

```bash
set -eo pipefail
(cd mobile && npm run typecheck && npm test)
git worktree list
git status -sb
```

**Secret hygiene:** Never read, print, or commit `~/.appstoreconnect/asc.env`, `*.p8`, `*.jks`, `*.keystore`, `key.properties`, `*.aab`, or `*.ipa`. Keep `mobile/cocktaillab-release.aab` gitignored.

## Step 2 — Build & Submit iOS (TestFlight)

Run from `mobile/` with `EAS_SKIP_AUTO_FINGERPRINT=1`:

```bash
cd mobile
EAS_SKIP_AUTO_FINGERPRINT=1 eas build --platform ios --profile production --non-interactive
EAS_SKIP_AUTO_FINGERPRINT=1 eas submit --platform ios --latest --non-interactive
```

Verify submission reaches `FINISHED` / `PROCESSING` in App Store Connect (`eas build:list --platform ios --limit 3` and `eas submit:list --platform ios --limit 3`). If TestFlight build requires internal group assignment or export-compliance confirmation, use the `browser` subagent if needed and stop cleanly at login/2FA if prompted.

## Step 3 — Build & Download Android `.aab` (Play Internal Testing)

```bash
cd mobile
EAS_SKIP_AUTO_FINGERPRINT=1 eas build --platform android --profile production --non-interactive
```

Once the EAS build reaches `FINISHED`:
1. Retrieve the `.aab` artifact URL from `eas build:list --platform android --limit 1 --json --non-interactive`.
2. Download cleanly to `mobile/cocktaillab-release.aab` (gitignored, confirm `git status -sb` stays clean).
3. Submit via `eas submit --platform android --latest --non-interactive` if Google Service Account credentials are configured in EAS, or upload `mobile/cocktaillab-release.aab` to the Play Console Internal Testing track (`4973827416803808558`).

## Step 4 — Verify & Report

Report exact build versions/numbers (`buildNumber` for iOS, `versionCode` for Android), EAS build/submission IDs, test/typecheck pass counts (`npm run typecheck && npm test`), and clean `git status -sb`.
