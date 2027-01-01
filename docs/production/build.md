# Building America for a phone

The production app is called America since 2026-12-30 and says “Login with America” on the launch image, the welcome, the web page and the store listing since the same day. The store build is made by two scripts in `expo/scripts/`, straight from this repository and straight to Apple and Google, with no build service in between (Sahil, 2026-12-30: “no EAS just deploy straight to apple and google”). They refuse to build without `EXPO_PUBLIC_LOGIN_SERVER` (an `https` address), `LOGIN_LINK_DOMAIN`, `LOGIN_BUNDLE_ID` and `LOGIN_ANDROID_PACKAGE`, with the placeholder identifier, with a `LOGIN_BUILD` that is not a positive whole number, or with a local, trial or liveness-test switch. Neither script has ever signed or uploaded anything.

What has been built: a Release build for the iPhone simulator, unsigned, on 2026-12-15. What has not: any build for a physical phone, any signed build, any Android build. No store account, certificate or profile was touched.

## The settings a release needs

| Variable | What it is | Who decides |
| --- | --- | --- |
| `APP_PROFILE=production`, `EXPO_PUBLIC_APP_PROFILE=production` | Selects the production app. Both, and the same. | Fixed |
| `EXPO_PUBLIC_LOGIN_SERVER` | The Login.gov origin, `https://…`. The app talks to nothing else and refuses a non-HTTPS address. | Login.gov engineering |
| `LOGIN_LINK_DOMAIN` | The domain whose links open the app. Adds `applinks:` and `webcredentials:` associated domains and the Android link filters. The domain has to serve the association files (fork PR #1). | Login.gov engineering |
| `LOGIN_BUNDLE_ID`, `LOGIN_ANDROID_PACKAGE` | The app’s identifiers. The default, `com.sahillavingia.login.proposal`, is a personal placeholder. **A real release needs GSA’s own.** | GSA’s Apple Account Holder; GSA’s Play account owner |
| `EXPO_PUBLIC_LOGIN_MERCHANT_ID` | Apple merchant identifier for Verify with Wallet. Without it the wallet button never shows on iPhone. | GSA’s Apple Account Holder, after Apple grants the entitlement |
| `LOGIN_VERSION`, `LOGIN_BUILD` | Marketing version, `YYYY.M.PATCH` (default `2027.1.0`) and build number (default `1`). | Whoever cuts the release |
| `LOGIN_APP_ATTEST_ENVIRONMENT` | `production` for anything distributed. | Fixed |
| `LOGIN_PINNED_CA_SPKI` | Two or more base64 SHA-256 digests of the public keys of the certificate authorities the server’s certificate may chain to, separated by commas. Written into App Transport Security’s pinned domains for the server’s host. Unset, the system trust store is used. | Login.gov engineering |
| `LOGIN_TRIAL=1`, `EXPO_PUBLIC_LOGIN_TRIAL=1` | A trial build for one person’s own phone: no server, the phone runs the checks itself and writes a result file with no personal data. Never for a build that is distributed. See [passport-readiness.md](passport-readiness.md). | Nobody: a development aid |

Never set `LOGIN_ALLOW_LOCAL` or `EXPO_PUBLIC_LOGIN_ALLOW_LOCAL` for a build that leaves a developer’s machine. They allow a plain-HTTP server on the same machine, add a test link scheme, and read a session or a first page from launch arguments (`-loginLocalSession <uuid>`, `-loginLocalRoute /sign_up/enter_email`), for driving the simulator against the mock.

The mock has one test fixture for looking at a signed-in page on a simulator that cannot be tapped from a script: started with `MOCK_FIXTURES=1`, `GET /mock/session?to=/verify/ssn` signs the calling session in as a seeded invented person and redirects. It is off unless that variable is set, is not part of what is asked of Login.gov, and nothing like it exists in the design.

## One command for a device build

From `expo/`, with Node 22, Xcode, and a signing team selected in Xcode for the bundle identifier:

```
APP_PROFILE=production EXPO_PUBLIC_APP_PROFILE=production \
EXPO_PUBLIC_LOGIN_SERVER=https://<login.gov origin> LOGIN_LINK_DOMAIN=<domain> \
LOGIN_BUNDLE_ID=<bundle id> EXPO_PUBLIC_LOGIN_MERCHANT_ID=<merchant id> \
npx expo run:ios --device --configuration Release
```

It regenerates `expo/ios` from the config, installs pods, builds and installs. That is a developer’s own build. A store build is the next section.

**This was not run against a physical phone here.** It needs the capabilities below on the App ID, which only the account holder can add.

## Building for the stores

Two scripts, each of which prints what it will do before it does it. Both set `APP_PROFILE=production`, `EXPO_PUBLIC_APP_PROFILE=production`, `LOGIN_APP_ATTEST_ENVIRONMENT=production` and `LOGIN_RELEASE=1`, which makes `app.config.ts` run the guards in `src/release.ts`. Credentials come from the environment or the keychain and are never committed (`*.p8`, `*.jks`, `*.p12`, `*.mobileprovision` and `*.key` are git-ignored).

| Variable | Needed by | What it is |
| --- | --- | --- |
| `EXPO_PUBLIC_LOGIN_SERVER`, `LOGIN_LINK_DOMAIN`, `LOGIN_BUNDLE_ID`, `LOGIN_ANDROID_PACKAGE` | both | See the table above. The scripts stop without them |
| `LOGIN_VERSION`, `LOGIN_BUILD` | both | Default `2027.1.0` and `1`. The version is the year, the month with no leading zero, then a number that starts at 0 each month. Never go back to a number like `1.0.1`: the App Store and the minimum-version check would treat it as older. `LOGIN_BUILD` is the iOS build number and the Android version code: a positive whole number, higher for every upload |
| `EXPO_PUBLIC_LOGIN_MERCHANT_ID`, `LOGIN_PINNED_CA_SPKI`, `LOGIN_PUSH`, `EXPO_PUBLIC_LOGIN_PUSH`, `LOGIN_GOOGLE_SERVICES` | both, optional | See the table above |
| `APPLE_TEAM_ID` | iOS, signed | GSA’s team ID |
| `ASC_KEY_ID`, `ASC_ISSUER_ID`, `ASC_KEY_PATH` | iOS, signed | An App Store Connect API key: its key ID, the issuer ID, and the path of its `.p8` file |
| `ANDROID_UPLOAD_KEYSTORE`, `ANDROID_UPLOAD_KEYSTORE_PASSWORD`, `ANDROID_UPLOAD_KEY_ALIAS`, `ANDROID_UPLOAD_KEY_PASSWORD` | Android, signed | GSA’s upload key. Play App Signing holds the signing key |
| `GOOGLE_PLAY_SERVICE_ACCOUNT_JSON` | Android, signed | The path of a service account’s JSON key that may release the app |
| `PLAY_TRACK`, `PLAY_STATUS` | Android, optional | Default `internal` and `draft`. Play takes only a draft release of an app that has never been published |
| `IOS_DESTINATION` | iOS, optional | The `xcodebuild` destination, default `generic/platform=iOS` |

**iOS** (`scripts/release-ios.sh`): `expo prebuild --platform ios`; `xcodebuild archive` with automatic signing for `APPLE_TEAM_ID`, authenticated with the API key (`-allowProvisioningUpdates -authenticationKeyPath -authenticationKeyID -authenticationKeyIssuerID`, so Xcode needs no signed-in account); `xcodebuild -exportArchive` with a generated `ExportOptions.plist` (method `app-store-connect`); then `xcrun altool --upload-app` with the same key. `--unsigned` stops after an archive with code signing off, which needs no account and cannot be uploaded; `--dry-run` is `--unsigned` and says so.

**Android** (`scripts/release-android.sh`): `expo prebuild --platform android`; `./gradlew bundleRelease` with `scripts/release-signing.init.gradle`, which reads the upload key from the environment so the generated `expo/android` is never edited; then `scripts/play-upload.mjs`, which has no dependencies. It signs a short-lived token with the service account key and, through the [Google Play Developer API](https://developers.google.com/android-publisher/api-ref/rest/v3/edits), opens an edit, uploads the bundle, puts it on the track and commits. `--dry-run` signs with the debug key and never uploads, so that bundle must never be uploaded.

What has run: the guards in tests, `play-upload.mjs` against a fake Play server in tests, and the dry runs listed in the pull request that added the scripts. What has not: a signed archive, an export, an upload to App Store Connect, an upload to Google Play, and anything with GSA’s accounts or keys.

## What the generated iPhone project contains

Checked in the generated `Info.plist` and entitlements after `expo prebuild`:

| Item | Value |
| --- | --- |
| `com.apple.developer.nfc.readersession.formats` | `TAG` |
| `NFCReaderUsageDescription` | “Reads the chip in your passport to prove who you are.” |
| `com.apple.developer.nfc.readersession.iso7816.select-identifiers` | `A0000002471001` (the passport application; nothing else is selected) |
| `com.apple.developer.devicecheck.appattest-environment` | `production` |
| `com.apple.developer.associated-domains` | `applinks:<domain>`, `webcredentials:<domain>` when `LOGIN_LINK_DOMAIN` is set |
| `NSCameraUsageDescription` | Covers both uses: the photo page’s two lines, and one face picture |
| `NSIdentityUsageDescription` | For the wallet ID |
| `ITSAppUsesNonExemptEncryption` | `true`; see below |
| `UIRequiredDeviceCapabilities` | `arm64`, `nfc` |
| App Transport Security | No arbitrary loads; no local networking |
| Privacy manifest | Not tracking; eight collected data types; four required-reason API categories used by React Native and Expo |
| Left out of the binary | Camera roll, microphone, notifications, Bluetooth, Face ID usage strings; the concept’s audio, BLE, sharing and reader modules |

Not in the project until Apple grants it: the Verify with Wallet entitlement (`com.apple.developer.in-app-identity-presentment` and its merchant identifiers). `[[GSA’S APPLE ACCOUNT HOLDER REQUESTS IT]]`

The launch image is the app’s mark (“Login with” over the flag and the name) on America’s page: in ink on the warm white page in light mode and in white on the night navy in dark mode (`dark` in the `expo-splash-screen` plugin), the same mark at the same place as the first frame of the app in each look. The web boot mark is the same two pictures chosen by `prefers-color-scheme`. The icon is the United States flag from `make_flag.py`, 1024 by 1024 without alpha. The name under the icon is a separate choice: the store name and the in-app mark say “Login with America”, but `CFBundleDisplayName` in `expo/app.config.ts` is “America”, because iOS squeezes the spaces out of an 18-character label and showed “LoginwithAmerica” under the icon on the iPhone 17 simulator. Android takes its label from the app name (not built here, so not looked at). Whether that is the name and icon GSA wants is GSA’s call.

## Export compliance

`ITSAppUsesNonExemptEncryption` is set to `true`. Apple’s guidance is that the answer is “no” only for an app that uses no encryption or only exempt forms, and that encryption provided by the operating system (HTTPS through the system) is exempt. This app also contains its own implementation of standard algorithms (3DES, AES, ECDH and the passport secure-messaging built on them, in JavaScript), which is standard encryption in addition to the operating system’s. So the conservative answer is that it is not exempt, and App Store Connect will ask the export questions at submission.

What follows from that is a decision for GSA’s counsel, not this document: `[[EXPORT CLASSIFICATION AND ANY ANNUAL SELF-CLASSIFICATION REPORT; A FRENCH DECLARATION ONLY IF DISTRIBUTED IN FRANCE]]`. Two things would simplify the answer: distributing in the United States only, or moving the chip cryptography onto the system’s own libraries.
