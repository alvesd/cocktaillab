#!/usr/bin/env bash
# Zero-membership local EAS build for CocktailLab (`ios` or `android`).
# Bypasses the EAS free-tier cloud queue while still using EAS-managed
# credentials and remote buildNumber/versionCode auto-increment.
set -eo pipefail

PLATFORM="${1:-}"
if [ "$PLATFORM" != "ios" ] && [ "$PLATFORM" != "android" ]; then
  echo "Usage: $0 <ios|android>" >&2
  exit 1
fi

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MOBILE_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
cd "$MOBILE_DIR"

export PATH="/opt/homebrew/bin:$PATH"
export LANG=en_US.UTF-8
export EAS_SKIP_AUTO_FINGERPRINT=1

if [ "$PLATFORM" = "android" ]; then
  export JAVA_HOME="${JAVA_HOME:-$(brew --prefix openjdk@17)}"
  if [ -d "$HOME/Library/Android/sdk" ]; then
    export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
  else
    export ANDROID_HOME="${ANDROID_HOME:-/opt/homebrew/share/android-commandlinetools}"
  fi
  export ANDROID_SDK_ROOT="$ANDROID_HOME"
  export PATH="$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"

  java -version
  if [ ! -d "$ANDROID_HOME/platforms" ]; then
    echo "ERROR: Android SDK platforms directory missing at $ANDROID_HOME/platforms" >&2
    exit 1
  fi

  eas build --platform android --profile production --local --non-interactive --output ./cocktaillab-release.aab
else
  eas build --platform ios --profile production --local --non-interactive --output ./cocktaillab-ios.ipa
fi
