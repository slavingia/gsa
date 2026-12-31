# Building America for a phone

The production app is called America since 2026-12-30. The store profile is `america-production` in `expo/eas.json`; it refuses to build without `EXPO_PUBLIC_LOGIN_SERVER`, `LOGIN_LINK_DOMAIN`, `LOGIN_BUNDLE_ID` and `LOGIN_ANDROID_PACKAGE` set in the EAS `production` environment, or with the placeholder identifier. It has not been run.

What has been built: a Release build for the iPhone simulator, unsigned, on 2026-12-15. What has not: any build for a physical phone, any signed build, any Android build. No store account, certificate or profile was touched.

## The settings a release needs

| Variable | What it is | Who decides |
| --- | --- | --- |
| `APP_PROFILE=production`, `EXPO_PUBLIC_APP_PROFILE=production` | Selects the production app. Both, and the same. | Fixed |
| `EXPO_PUBLIC_LOGIN_SERVER` | The Login.gov origin, `https://…`. The app talks to nothing else and refuses a non-HTTPS address. | Login.gov engineering |
| `LOGIN_LINK_DOMAIN` | The domain whose links open the app. Adds `applinks:` and `webcredentials:` associated domains and the Android link filters. The domain has to serve the association files (fork PR #1). | Login.gov engineering |
| `LOGIN_BUNDLE_ID`, `LOGIN_ANDROID_PACKAGE` | The app’s identifiers. The default, `com.sahillavingia.login.proposal`, is a personal placeholder. **A real release needs GSA’s own.** | GSA’s Apple Account Holder; GSA’s Play account owner |
| `EXPO_PUBLIC_LOGIN_MERCHANT_ID` | Apple merchant identifier for Verify with Wallet. Without it the wallet button never shows on iPhone. | GSA’s Apple Account Holder, after Apple grants the entitlement |
| `LOGIN_VERSION`, `LOGIN_BUILD` | Marketing version (default `1.0.0`) and build number (default `1`). | Whoever cuts the release |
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

It regenerates `expo/ios` from the config, installs pods, builds and installs. For a store build, `eas build --profile login-production --platform ios` with the same variables set as EAS secrets or environment (`expo/eas.json`); that profile has never been run.

**This was not run against a physical phone here.** It needs the capabilities below on the App ID, which only the account holder can add.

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

The launch image is America’s mark (the flag and the name) on America’s page: in ink on the warm white page in light mode and in white on the night navy in dark mode (`dark` in the `expo-splash-screen` plugin), the same mark at the same place as the first frame of the app in each look. The web boot mark is the same two pictures chosen by `prefers-color-scheme`. The icon is the United States flag from `make_flag.py`, 1024 by 1024 without alpha. Whether that is the name and icon GSA wants is GSA’s call.

## Export compliance

`ITSAppUsesNonExemptEncryption` is set to `true`. Apple’s guidance is that the answer is “no” only for an app that uses no encryption or only exempt forms, and that encryption provided by the operating system (HTTPS through the system) is exempt. This app also contains its own implementation of standard algorithms (3DES, AES, ECDH and the passport secure-messaging built on them, in JavaScript), which is standard encryption in addition to the operating system’s. So the conservative answer is that it is not exempt, and App Store Connect will ask the export questions at submission.

What follows from that is a decision for GSA’s counsel, not this document: `[[EXPORT CLASSIFICATION AND ANY ANNUAL SELF-CLASSIFICATION REPORT; A FRENCH DECLARATION ONLY IF DISTRIBUTED IN FRANCE]]`. Two things would simplify the answer: distributing in the United States only, or moving the chip cryptography onto the system’s own libraries.
