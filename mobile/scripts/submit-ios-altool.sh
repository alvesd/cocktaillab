#!/usr/bin/env bash
# Direct TestFlight upload via Apple `xcrun altool` (zero EAS Submit queue).
# Expects ~/.appstoreconnect/asc.env defining ASC_KEY_ID and ASC_ISSUER_ID, and
# ~/.appstoreconnect/private_keys/AuthKey_<ASC_KEY_ID>.p8.
set -eo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MOBILE_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
IPA_PATH="${1:-$MOBILE_DIR/cocktaillab-ios.ipa}"

if [ ! -s "$IPA_PATH" ]; then
  echo "ERROR: iOS IPA not found at $IPA_PATH" >&2
  exit 1
fi

ASC_ENV="$HOME/.appstoreconnect/asc.env"
if [ ! -s "$ASC_ENV" ]; then
  echo "ERROR: Missing App Store Connect env file at $ASC_ENV" >&2
  exit 1
fi

# shellcheck source=/dev/null
source "$ASC_ENV"
if [ -z "${ASC_KEY_ID:-}" ] || [ -z "${ASC_ISSUER_ID:-}" ]; then
  echo "ERROR: ASC_KEY_ID or ASC_ISSUER_ID unset in $ASC_ENV" >&2
  exit 1
fi

xcrun altool --upload-app --type ios -f "$IPA_PATH" \
  --apiKey "$ASC_KEY_ID" --apiIssuer "$ASC_ISSUER_ID"
