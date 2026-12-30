#!/usr/bin/env bash
# Builds America for the App Store and uploads it to App Store Connect, straight from this machine.
# No build service sits in between: `expo prebuild`, `xcodebuild archive`, `xcodebuild -exportArchive`, `xcrun altool`.
#
#   scripts/release-ios.sh              signed archive, export, upload to App Store Connect (TestFlight)
#   scripts/release-ios.sh --unsigned   the archive only, with code signing off. No account or key is needed. Not uploadable.
#   scripts/release-ios.sh --dry-run    the same as --unsigned, and says it will not export or upload. Never logs in.
#
# Run it from anywhere on a Mac with Xcode and Node 22. docs/production/build.md lists every variable.
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=release-common.sh
source "$HERE/release-common.sh"

UNSIGNED=0
DRY_RUN="${DRY_RUN:-0}"
for arg in "$@"; do
  case "$arg" in
    --unsigned) UNSIGNED=1 ;;
    --dry-run) DRY_RUN=1 ;;
    -h|--help) sed -n '2,10p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) release_fail "unknown argument $arg" ;;
  esac
done
[ "$DRY_RUN" = 1 ] && UNSIGNED=1

release_prepare "$HERE"
OUT="$EXPO_DIR/build/release"
ARCHIVE="$OUT/America.xcarchive"
DESTINATION="${IOS_DESTINATION:-generic/platform=iOS}"

if [ "$UNSIGNED" = 0 ]; then
  # The account that signs and uploads. The key is an App Store Connect API key: nothing here asks for a password.
  release_need APPLE_TEAM_ID ASC_KEY_ID ASC_ISSUER_ID ASC_KEY_PATH
  [ -f "$ASC_KEY_PATH" ] || release_fail "ASC_KEY_PATH ($ASC_KEY_PATH) is not a file"
  [ "$(uname)" = Darwin ] || release_fail "the iOS release builds on a Mac"
fi

echo "America for iOS, version $LOGIN_VERSION build $LOGIN_BUILD"
echo "  bundle ID   $LOGIN_BUNDLE_ID"
echo "  server      $EXPO_PUBLIC_LOGIN_SERVER (link domain $LOGIN_LINK_DOMAIN)"
echo "  will do     1. expo prebuild --platform ios (replaces expo/ios, which is generated and not committed)"
if [ "$UNSIGNED" = 1 ]; then
  echo "              2. xcodebuild archive, code signing off, for $DESTINATION"
  echo "              stops there: nothing is exported, signed or uploaded, and nothing logs in"
else
  echo "              2. xcodebuild archive, automatic signing for team $APPLE_TEAM_ID, API key $ASC_KEY_ID"
  echo "              3. xcodebuild -exportArchive (method app-store-connect)"
  echo "              4. xcrun altool --upload-app to App Store Connect"
fi

rm -rf "$OUT"
mkdir -p "$OUT"
npx expo prebuild --platform ios

WORKSPACE="$(find ios -maxdepth 1 -name '*.xcworkspace' | head -n 1)"
[ -n "$WORKSPACE" ] || release_fail "prebuild made no workspace"
SCHEME="$(basename "$WORKSPACE" .xcworkspace)"

if [ "$UNSIGNED" = 1 ]; then
  xcodebuild archive -workspace "$WORKSPACE" -scheme "$SCHEME" -configuration Release \
    -destination "$DESTINATION" -archivePath "$ARCHIVE" \
    CODE_SIGNING_ALLOWED=NO CODE_SIGNING_REQUIRED=NO CODE_SIGN_IDENTITY=""
  echo "Unsigned archive: $ARCHIVE"
  [ "$DRY_RUN" = 1 ] && echo "Dry run: not exported, not uploaded."
  exit 0
fi

AUTH=(-allowProvisioningUpdates -authenticationKeyPath "$ASC_KEY_PATH" -authenticationKeyID "$ASC_KEY_ID" -authenticationKeyIssuerID "$ASC_ISSUER_ID")
xcodebuild archive -workspace "$WORKSPACE" -scheme "$SCHEME" -configuration Release \
  -destination 'generic/platform=iOS' -archivePath "$ARCHIVE" \
  DEVELOPMENT_TEAM="$APPLE_TEAM_ID" CODE_SIGN_STYLE=Automatic "${AUTH[@]}"

cat > "$OUT/ExportOptions.plist" <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>method</key><string>app-store-connect</string>
  <key>teamID</key><string>$APPLE_TEAM_ID</string>
  <key>signingStyle</key><string>automatic</string>
  <key>destination</key><string>export</string>
  <key>uploadSymbols</key><true/>
</dict></plist>
PLIST
xcodebuild -exportArchive -archivePath "$ARCHIVE" -exportPath "$OUT/export" -exportOptionsPlist "$OUT/ExportOptions.plist" "${AUTH[@]}"

IPA="$(find "$OUT/export" -maxdepth 1 -name '*.ipa' | head -n 1)"
[ -n "$IPA" ] || release_fail "the export made no .ipa"
# altool reads the key file named by --p8-file-path. The key never leaves the path the owner keeps it at.
xcrun altool --upload-app -f "$IPA" --api-key "$ASC_KEY_ID" --api-issuer "$ASC_ISSUER_ID" --p8-file-path "$ASC_KEY_PATH" --output-format normal
echo "Uploaded $IPA. It appears in TestFlight once App Store Connect has processed it."
