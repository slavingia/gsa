# From this build to the stores

`expo/scripts/release-ios.sh` and `expo/scripts/release-android.sh` build America, the production profile, for store distribution and upload it straight to App Store Connect and Google Play, with no build service in between ([build.md](build.md#building-for-the-stores)). This page lists what has to happen between that build and America being live, in order and by owner. [launch-flags.md](launch-flags.md) says what each flag needs. It is a design proposal: nobody at Login.gov, GSA, Apple or Google has seen it or agreed to any of it, and nothing here has been requested, created or submitted.

## Where it stands (2026-12-30)

- Built: a Release build for the iPhone simulator from this branch, unsigned, run against this repo’s mock (`idp-mock/`). No signed build, no device archive signed for distribution, no Android build. The release scripts have had an unsigned dry run and nothing more: no signing, no upload, no login.
- Real hardware: in the concept build, one real U.S. passport chip read on an iPhone 16 Pro on 2026-12-15. That passport offered no copy check, so today’s server draft would refuse it unless `passport_chip_without_copy_check_accepted` is on. The production screens have never run on a phone.
- Server: four drafts in GSA-TTS/identity-idp, all unmerged, all flags off by default. Six more for alerts and for opening cold on 2027-01-01 ([#134](https://github.com/slavingia/gsa/issues/134)).

## 1. Login.gov engineering

1. Review and merge, in this order, each behind its flags: [#14139](https://github.com/GSA-TTS/identity-idp/pull/14139) (association files, passkey origins, app attestation, JSON pages), [#14148](https://github.com/GSA-TTS/identity-idp/pull/14148) (passport chip in the app), [#14141](https://github.com/GSA-TTS/identity-idp/pull/14141) (selfie against the chip photo, passkey from the hand-off), [#14140](https://github.com/GSA-TTS/identity-idp/pull/14140) (wallet digital IDs and mDLs).
2. In a staging environment, turn on:
   - `native_app_association_enabled`, with `native_app_ios_app_ids` (team ID and GSA’s bundle ID) and `native_app_android_apps` (package and release signing digest)
   - `native_app_attestation_enabled` (`native_app_attestation_allow_development` only on a developer’s own server), and Google’s current roots in `native_app_attestation_android_root_certificates`
   - `native_app_page_json_enabled` and `native_app_document_step_enabled` for the cold door
   - `webauthn_native_app_origins_enabled` for passkeys from Android
   - `passport_chip_in_app_enabled`, `doc_auth_passports_enabled`, `passport_chip_offer_platforms`, a non-zero `passport_chip_top_suggestion_percent`, `passport_chip_app_store_url` and `passport_chip_play_store_url` once the listings exist
3. Source country signing certificates and revocation lists (`passport_chip_csca_certificates` or `passport_chip_master_list_paths`, `passport_chip_revocation_lists`) with the State Department, under terms that allow it. Without them every chip read is refused.
4. Decide on a chip with no copy check (`passport_chip_without_copy_check_accepted`). Most U.S. passports read so far have none.
5. The hand-off from the website ships with no selfie (`selfie` is off). Opened cold, a passport chip needs one (`passportSelfie`): NIST SP 800-63A-4 does not let a chip read alone verify the person (section 4.2.6.3, the biometric pathway, or a person's visual comparison, 4.2.6.1). Until a face-comparison service is chosen, with a privacy impact assessment, keep `face_match_adapter: none`: a cold passport then signs in without being verified, and a wallet mDL is the self-serve way to IAL2.
6. Wallet IDs: `digital_id_enabled`, `digital_id_in_app_enabled`, the Apple values (`digital_id_apple_merchant_id`, `digital_id_apple_team_id`, `digital_id_apple_private_key`), the Google values (`digital_id_google_rp_metadata` / `gw_rp_metadata_bytes`, `digital_id_iso_mdoc_certificate` and key), and the trusted issuer roots in `digital_id_trusted_issuers`: Apple’s (`apki202505`), Google’s (`Google_IACA_Root_US`), and each state’s IACA root, each fetched from its publisher and checked. `digital_id_satisfies_facial_match` turns on the no-selfie digital evidence pathway (NIST SP 800-63A-4 section 4.2.6.2) for a state mDL; it is a Rev. 4 pathway and Login.gov's IAL2 is against Rev. 3, so turning it on is identity assurance's decision. Apple's and Google's IDs made from a passport are not a NIST-listed SUPERIOR type and stay refused unless `digital_id_platform_id_issuers` names them.
7. Serve `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` from the domain in `LOGIN_LINK_DOMAIN`.
8. Give the store reviewers a staging server and a review account.
9. Finish the cold door the store build now depends on. Drafted, on top of [#14224](https://github.com/GSA-TTS/identity-idp/pull/14224): a session the app starts with no website ([#14313](https://github.com/GSA-TTS/identity-idp/pull/14313)), an account made from a digital ID with no email or password ([#14352](https://github.com/GSA-TTS/identity-idp/pull/14352)), and the Social Security number step ([#14355](https://github.com/GSA-TTS/identity-idp/pull/14355)). Also drafted: consent before an ID is checked ([#14389](https://github.com/GSA-TTS/identity-idp/pull/14389)), an email address before an agency’s website ([#14390](https://github.com/GSA-TTS/identity-idp/pull/14390)), discoverable passkey sign-in from the app ([#14391](https://github.com/GSA-TTS/identity-idp/pull/14391)), deleting an account with no password ([#14395](https://github.com/GSA-TTS/identity-idp/pull/14395)), and creating a password to finish verifying ([#14396](https://github.com/GSA-TTS/identity-idp/pull/14396)). The app’s side is in [#140](https://github.com/slavingia/gsa/pull/140), [#145](https://github.com/slavingia/gsa/pull/145) and [#139](https://github.com/slavingia/gsa/pull/139). Finishing verification with the passkey in place of a password is [#14404](https://github.com/GSA-TTS/identity-idp/pull/14404), behind `feature_passkey_unlock_enabled`. In no pull request yet: recovery without email. The list is in the go-live issue on cold sign-in; NIST answers the policy questions except the two it names as open (trust in platform passport-derived IDs, and the Rev. 4 transition). Until then the store build's welcome buttons say these are not on yet and point to the website.
10. Alerts are drafted in [#14278](https://github.com/GSA-TTS/identity-idp/pull/14278), [#14293](https://github.com/GSA-TTS/identity-idp/pull/14293) and [#14349](https://github.com/GSA-TTS/identity-idp/pull/14349), behind `native_app_push_enabled`. Before turning them on: an Amazon Web Services project that holds Apple’s and Google’s keys ([#110](https://github.com/slavingia/gsa/issues/110)), and a check of how Amazon reports a token that Apple or Google has dropped.
11. Decide the build settings the release scripts read from the environment: `EXPO_PUBLIC_LOGIN_SERVER`, `LOGIN_LINK_DOMAIN`, `LOGIN_BUNDLE_ID`, `LOGIN_ANDROID_PACKAGE`, `LOGIN_PINNED_CA_SPKI`, and `EXPO_PUBLIC_LOGIN_MERCHANT_ID` once Apple grants it. The scripts refuse to run without the first four.

## 2. GSA’s Apple Account Holder

1. Register the App ID under GSA’s team with NFC Tag Reading, App Attest and Associated Domains (`applinks:` and `webcredentials:` for the Login.gov domain). Push Notifications only when the alert sender exists.
2. Request the Verify with Wallet entitlement (`com.apple.developer.in-app-identity-presentment`) and create a merchant identifier. Draft request: [registration/apple.md](registration/apple.md).
3. Get the reader certificate through Apple Business Connect, for the website’s own request to Apple Wallet.
4. Create the App Store Connect record with the name “Login with America” (whether it is free can only be learned there) and an App Store Connect API key (key ID, issuer ID and the `.p8` file) for `release-ios.sh` to sign and upload with. Xcode makes the distribution certificate and profile from that key under GSA’s team (`-allowProvisioningUpdates`); the key stays in GSA’s keychain or secret store, never this repository.
5. Answer the export compliance questions. The app ships its own standard encryption (passport secure messaging), so `ITSAppUsesNonExemptEncryption` is `true`: see [build.md](build.md#export-compliance). Counsel decides the classification.

## 3. GSA’s Google Play owner

1. Create the Play Console record and the package name; enrol in Play App Signing, create an upload key and a service account with access to the Play Developer API (for `release-android.sh`), and give Login.gov the signing digest for `assetlinks.json` and `native_app_android_apps`.
2. Google Wallet verifier onboarding: register as a relying party, get `gw_rp_metadata_bytes` and the reader certificate. Draft: [registration/google.md](registration/google.md).
3. Build Android for the first time: `react-native-nfc-manager` and the `login-device` module have never been compiled for Android here ([android.md](android.md)). The camera view is iOS only, so Android types the passport lines.

## 4. GSA privacy, counsel and communications

1. A privacy policy at a public address ([store/privacy-policy-outline.md](store/privacy-policy-outline.md)), and the App Store privacy and Play data safety answers ([store/privacy-answers.md](store/privacy-answers.md)).
2. The listing text, icon and name ([store/listing.md](store/listing.md)), reviewed against what the server actually offers at launch. Do not name an identity level.
3. Review notes ([store/review-notes.md](store/review-notes.md)) with the staging account.
4. Whether “Login with America” is the name (Sahil, 2026-12-30: “that will be the production version app, Login.gov app, so Login with America makes more sense”). See #109. The icon is the United States flag; the app uses no agency seal or Login.gov mark.
5. USA.gov’s agreement for Find benefits, and a Spanish reviewer.
6. Accessibility: VoiceOver and TalkBack on a phone ([store/accessibility.md](store/accessibility.md)).

## 5. Release

1. On a Mac with GSA’s App Store Connect API key, `expo/scripts/release-ios.sh`; with GSA’s upload key and Play service account, `expo/scripts/release-android.sh`. Each builds, signs and uploads (to TestFlight, and to Play’s internal track as a draft) straight from this repository. Never run with a personal account or a personal key. `--dry-run` builds without signing or uploading.
2. TestFlight and Play internal testing against staging: read real passports of several issue years, try the camera, a passkey, and a wallet ID once Apple and Google answer.
3. Submit for review. Raise `LOGIN_BUILD` for each upload.

## What Sahil can try today on his own phone

None of this needs anyone else.

- **The passport chip.** The trial build in [passport-readiness.md](passport-readiness.md#the-one-thing-only-you-can-do) runs the server’s checks on the phone and writes a result file with no personal data. It now opens as America. It needs a personal development team with NFC Tag Reading, and a bundle ID of its own (`com.sahillavingia.login.trial`).
- **The photo page camera.** The same build points the camera at the passport’s two lines. It has never been tried on a real passport.
- **App Attest.** The trial build records whether App Attest works for its bundle ID (`attest` in the result file), with `LOGIN_APP_ATTEST_ENVIRONMENT=development`.
- **Find benefits.** Off in the first build; works on the phone with no server when turned back on.
- **The cold door against the mock.** A Release build with `LOGIN_ALLOW_LOCAL=1` against `idp-mock/server.mjs` on the same network. Never distribute such a build.

What he cannot try: a wallet ID (no entitlement, no relying-party registration, no trusted issuers), a real Login.gov sign-in from the app (no server has the page descriptions), and alerts (no APNs key, and the sender is an unmerged draft).
