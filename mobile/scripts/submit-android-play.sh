#!/usr/bin/env bash
# Direct Google Play Internal submission via Fastlane Supply when service
# account JSON is present; otherwise validates the `.aab` for manual Play
# Console Internal Testing upload (`4973827416803808558`). Zero EAS queue.
set -eo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MOBILE_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
AAB_PATH="${1:-$MOBILE_DIR/cocktaillab-release.aab}"
KEY_JSON="$MOBILE_DIR/credentials/android/play-service-account.json"

if [ ! -s "$AAB_PATH" ]; then
  echo "ERROR: Android App Bundle not found at $AAB_PATH" >&2
  exit 1
fi

if ! unzip -l "$AAB_PATH" BundleConfig.pb >/dev/null 2>&1; then
  echo "ERROR: $AAB_PATH does not appear to be a valid AAB (missing BundleConfig.pb)" >&2
  exit 1
fi

export PATH="/opt/homebrew/bin:$PATH"

if [ -s "$KEY_JSON" ]; then
  fastlane supply \
    --package_name us.alves.cocktaillab \
    --aab "$AAB_PATH" \
    --track internal \
    --json_key "$KEY_JSON" \
    --skip_upload_apk true \
    --skip_upload_metadata true \
    --skip_upload_images true \
    --skip_upload_screenshots true
else
  echo "No Google Play service account JSON found at $KEY_JSON."
  echo "AAB verified and ready for manual Google Play Console Internal Testing (4973827416803808558) upload:"
  echo "  $AAB_PATH"
fi
