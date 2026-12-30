#!/usr/bin/env bash
# Builds America for Google Play and uploads it through the Google Play Developer API, straight from this machine.
# No build service sits in between: `expo prebuild`, Gradle `bundleRelease` signed with GSA's upload key, then
# scripts/play-upload.mjs.
#
#   scripts/release-android.sh            signed bundle, upload to the internal track as a draft release
#   scripts/release-android.sh --dry-run  prebuild and bundleRelease only, signed with the debug key and never uploaded
#
# Run it with Node 22, a JDK 17 or newer and the Android SDK (ANDROID_HOME). docs/production/build.md lists every variable.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=release-common.sh
source "$HERE/release-common.sh"

DRY_RUN="${DRY_RUN:-0}"
for arg in "$@"; do
  case "$arg" in
    --dry-run) DRY_RUN=1 ;;
    -h|--help) sed -n '2,9p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) release_fail "unknown argument $arg" ;;
  esac
done

release_prepare "$HERE"
TRACK="${PLAY_TRACK:-internal}"
STATUS="${PLAY_STATUS:-draft}"

if [ "$DRY_RUN" = 0 ]; then
  release_need ANDROID_UPLOAD_KEYSTORE ANDROID_UPLOAD_KEYSTORE_PASSWORD ANDROID_UPLOAD_KEY_ALIAS ANDROID_UPLOAD_KEY_PASSWORD GOOGLE_PLAY_SERVICE_ACCOUNT_JSON
  [ -f "$ANDROID_UPLOAD_KEYSTORE" ] || release_fail "ANDROID_UPLOAD_KEYSTORE is not a file"
  [ -f "$GOOGLE_PLAY_SERVICE_ACCOUNT_JSON" ] || release_fail "GOOGLE_PLAY_SERVICE_ACCOUNT_JSON is not a file"
fi

echo "America for Android, version $LOGIN_VERSION, version code $LOGIN_BUILD"
echo "  package     $LOGIN_ANDROID_PACKAGE"
echo "  server      $EXPO_PUBLIC_LOGIN_SERVER (link domain $LOGIN_LINK_DOMAIN)"
echo "  will do     1. expo prebuild --platform android (replaces expo/android, which is generated and not committed)"
if [ "$DRY_RUN" = 1 ]; then
  echo "              2. gradlew bundleRelease, signed with the debug key"
  echo "              stops there: nothing is signed with an upload key or uploaded, and nothing logs in"
else
  echo "              2. gradlew bundleRelease, signed with the upload key in ANDROID_UPLOAD_KEYSTORE"
  echo "              3. upload to the $TRACK track as a $STATUS release through the Google Play Developer API"
fi

npx expo prebuild --platform android
cd android
if [ "$DRY_RUN" = 1 ]; then
  ./gradlew bundleRelease
else
  # The init script reads the ANDROID_UPLOAD_* variables itself, so no secret is written to a file.
  ./gradlew -I "$HERE/release-signing.init.gradle" bundleRelease
fi
AAB="$(pwd)/app/build/outputs/bundle/release/app-release.aab"
[ -f "$AAB" ] || release_fail "the build made no $AAB"
echo "Bundle: $AAB"
if [ "$DRY_RUN" = 1 ]; then
  echo "Dry run: signed with the debug key, not uploaded. Never upload this file."
  exit 0
fi
node "$HERE/play-upload.mjs" "$LOGIN_ANDROID_PACKAGE" "$AAB" --track "$TRACK" --status "$STATUS"
