# Shared by release-ios.sh and release-android.sh. Sourced, not run.
#
# The store build is the production profile with nothing acted in it. This is where its fixed settings live (they were
# the `america-production` profile in eas.json), and where the guards run. The values GSA has to supply come from the
# environment, never from this repository.

release_fail() {
  echo "error: $*" >&2
  exit 1
}

# The personal placeholder identifier app.config.ts also refuses. Keep the two in step (src/release.ts has the rest).
RELEASE_PLACEHOLDER='com.sahillavingia.login.proposal'

release_need() {
  local missing=()
  for name in "$@"; do
    [ -n "${!name:-}" ] || missing+=("$name")
  done
  [ ${#missing[@]} -eq 0 ] || release_fail "set ${missing[*]} in the environment"
}

# release_prepare <script dir>: fixes the profile, runs the guards, and leaves the project directory as the cwd.
release_prepare() {
  EXPO_DIR="$(cd "$1/.." && pwd)"
  cd "$EXPO_DIR"
  export APP_PROFILE=production
  export EXPO_PUBLIC_APP_PROFILE=production
  export LOGIN_APP_ATTEST_ENVIRONMENT=production
  export LOGIN_VERSION="${LOGIN_VERSION:-2027.1.0}"
  export LOGIN_BUILD="${LOGIN_BUILD:-1}"
  export LOGIN_RELEASE=1
  # LOGIN_BUILD is the iOS build number and the Android version code: each upload to a store needs a higher one.
  [[ "$LOGIN_BUILD" =~ ^[1-9][0-9]*$ ]] || release_fail "LOGIN_BUILD must be a positive whole number, not '$LOGIN_BUILD'"
  [[ "$LOGIN_VERSION" =~ ^[0-9]+(\.[0-9]+){1,2}$ ]] || release_fail "LOGIN_VERSION must look like 2027.1.0, not '$LOGIN_VERSION'"
  release_need EXPO_PUBLIC_LOGIN_SERVER LOGIN_LINK_DOMAIN LOGIN_BUNDLE_ID LOGIN_ANDROID_PACKAGE
  [[ "$EXPO_PUBLIC_LOGIN_SERVER" =~ ^https://[^/[:space:]]+ ]] || release_fail "EXPO_PUBLIC_LOGIN_SERVER must be an https address"
  [ "$LOGIN_BUNDLE_ID" != "$RELEASE_PLACEHOLDER" ] && [ "$LOGIN_ANDROID_PACKAGE" != "$RELEASE_PLACEHOLDER" ] || release_fail "the placeholder identifier $RELEASE_PLACEHOLDER cannot be released"
  local name
  for name in LOGIN_ALLOW_LOCAL EXPO_PUBLIC_LOGIN_ALLOW_LOCAL LOGIN_TRIAL EXPO_PUBLIC_LOGIN_TRIAL LOGIN_FACE_LIVENESS EXPO_PUBLIC_LOGIN_FACE_LIVENESS; do
    [ -z "${!name:-}" ] || release_fail "$name is set: a release cannot be a local, trial or liveness-test build"
  done
  # Anything else app.config.ts refuses stops here too, before a native project is made.
  npx --no-install expo config --type public >/dev/null || release_fail "app.config.ts refused this environment"
}
