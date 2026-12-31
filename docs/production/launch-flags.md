# What the America store build turns on

The store build is the production profile (`APP_PROFILE=production`, `EXPO_PUBLIC_APP_PROFILE=production`), built by `expo/scripts/release-ios.sh` and `expo/scripts/release-android.sh`, which set `APP_PROFILE=production`, `EXPO_PUBLIC_APP_PROFILE=production` and `LOGIN_RELEASE=1`. Its flags are `production` in `expo/src/flags.ts`; `src/flags.test.ts` holds this exact list, so changing it means changing the test. Nothing in it is acted: no sample people, no sample chip, no harness switch (`switchable` is false in the phone build). A step whose credential does not exist yet is hidden or falls back, never faked.

It is a design proposal. Login.gov, GSA, the State Department, Apple and Google have not seen it or agreed to any of it, and every server change named here is a draft with its flags off.

Server drafts, all in GSA-TTS/identity-idp, all draft and unmerged on 2026-12-30:
[#14139](https://github.com/GSA-TTS/identity-idp/pull/14139) native app support,
[#14148](https://github.com/GSA-TTS/identity-idp/pull/14148) passport chip in the app,
[#14140](https://github.com/GSA-TTS/identity-idp/pull/14140) Apple Wallet and Google Wallet digital IDs and mDLs,
[#14141](https://github.com/GSA-TTS/identity-idp/pull/14141) selfie against the chip photo, and a passkey from the hand-off.

## On in the store build

| Flag | Why it ships | Server: PR and configuration | Apple / Google | With the dependency missing |
| --- | --- | --- | --- | --- |
| `appHandoff` | The front door from the website. Carries only a short-lived session reference | #14139 `native_app_association_enabled`, `native_app_ios_app_ids`, `native_app_android_apps`; #14148 `passport_chip_in_app_enabled` | Associated Domains (`applinks:`) on the App ID; Android App Links need the release signing digest in `assetlinks.json` | Without association files a link opens the website, not the app. With the chip path off the app’s endpoints answer 503 and the welcome says to sign in without scanning |
| `passportChip` | The one thing a browser cannot do; did one real read on an iPhone 16 Pro on 2026-12-15 | #14148 `passport_chip_in_app_enabled`, `doc_auth_passports_enabled`, `passport_chip_offer_platforms`, `passport_chip_top_suggestion_percent`, `passport_chip_csca_certificates` or `passport_chip_master_list_paths`, `passport_chip_revocation_lists` | NFC Tag Reading on the App ID (`TAG`, select identifier `A0000002471001`) | No country certificates configured: the server refuses every read. A chip with no copy check is refused (`copy_check_unavailable`) unless `passport_chip_without_copy_check_accepted`; the screen says to use the site |
| `deviceAttestation` | Every chip, wallet and page request says it came from the real app on a real phone; it stands in for reCAPTCHA | #14139 `native_app_attestation_enabled` (required by #14148 and #14140 too), `native_app_attestation_android_root_certificates` | App Attest on the App ID, environment `production`; Android hardware key attestation (no Play Integrity) | With it off on the server, the app is not offered and its endpoints answer 503 |
| `boundActiveAuthentication` | The chip signs a challenge made from the server’s nonce, so the server can tell an original chip from a copy | #14148 (applies whenever the chip has data group 15) | None | A chip without data group 15 has no such signature; see the copy-check row above |
| `mrzCamera` | Reads the two lines on the photo page on the phone, in place of typing them | None | Camera usage string | Typed fields (“Type it instead”). Android has no camera view yet and always types |
| `walletId` | Apple Wallet’s Digital ID (from a passport) and state driver’s licenses and IDs in Apple Wallet; Google Wallet’s ID pass and state mDLs through Credential Manager. The server verifies ISO 18013-5 and 23220 itself, no vendor | #14140 `digital_id_enabled`, `digital_id_in_app_enabled`, `digital_id_trusted_issuers` (empty), `digital_id_apple_merchant_id`, `digital_id_apple_team_id`, `digital_id_apple_private_key`, `digital_id_google_rp_metadata` / `gw_rp_metadata_bytes`, `digital_id_iso_mdoc_certificate` and key; `digital_id_satisfies_facial_match` is a policy flag | Apple: Verify with Wallet entitlement and a merchant identifier (`EXPO_PUBLIC_LOGIN_MERCHANT_ID`); Apple Business Connect certificate for the web request. Google: verifier onboarding and its reader certificate | The button is hidden. On iPhone `ready()` returns `not_offered` unless the server advertises `apple_identity_document`, the build has a merchant ID and `canRequestDocument` says yes; without the entitlement the build has no merchant ID and never shows it. On Android it shows only when the server sends an OpenID4VP request. With no trusted issuer for a document type the server offers nothing and refuses every presentation |
| `passkey` | Face or touch unlock for the Login.gov account, through the system sheet | #14139 `webauthn_native_app_origins_enabled`; #14141 `passport_chip_passkey_enabled` | `webcredentials:` associated domain | Not offered: no button is drawn |
| `passkey` (cold sign-in) | **Sign in with a passkey** is the first button on the cold welcome: a discoverable passkey, no email, user verification required | #14147 (passkey-first sign-in on the website), #14220 (a passkey opens encrypted data); the app's own endpoint (`GET`/`POST /api/app/passkey_sign_in`) is not in any PR: see the go-live issue on cold sign-in | `webcredentials:` associated domain | The server answers 404 and the button says sign-in with a passkey is not on yet and points to the digital ID. Android has no passkey assertion in the native module yet and says so |
| `digitalIdSignIn` | **Continue with your digital ID** (wallet ID, or **Scan your passport**) signs a person in or makes their account, with no email and no password, then offers a passkey | Not in any PR: the app starts a session with no website (`POST /api/app/digital_id_sessions`), and the server finds or makes the account from the ID. See the go-live issue on cold sign-in. Then #14148 and #14140 for the evidence and #14218 for the passkey | As for `walletId` and `passportChip` | The server answers 404 and the button says starting with a digital ID is not on yet, with a way to the website. Only the mock has it |
| `digitalIal2` | After a cold digital ID, the person types their Social Security number; the server checks it with the ID's name and date of birth (SSA match through its resolution step), then the phone (or a letter) step runs, then a passkey. Verified with no document photos and no selfie | Not in any PR: `POST /api/app/digital_id_sessions/ssn`, a digital-evidence verification path with no document capture and no password re-entry. See the go-live issue. Its trust decision is a policy question there, not assumed | None | The screen is only reached when the server's answer to the wallet or chip says `next: ssn`, which no real server sends today, so with no server support the person is signed in and not verified |
| `formsClient` | Draws the account, phone step and other pages the server describes, with no web view | #14139 `native_app_page_json_enabled`, `native_app_document_step_enabled`; attestation in place of reCAPTCHA | None | With no descriptions the page screen says it cannot reach the server. Any page or link that is an email and password form is not drawn in the store build: the app goes back to the welcome |
| `accountAlerts` | Alerts when the account is signed in to or changed, with nothing about the person in them | The push endpoints in `docs/production/alerts.md` (not in any of the four PRs) | APNs key and Push Notifications on the App ID; a Firebase project | Off at runtime unless the build has `LOGIN_PUSH=1` and `EXPO_PUBLIC_LOGIN_PUSH=1`: without them the entitlement is removed and no alert screen is shown. The store profile does not set them until the sender exists |

## Off in the store build

| Flag | Why it is off |
| --- | --- |
| `selfie` | No face step in the first production build: a passport chip read or a wallet ID is the whole check. If the server asks for a face anyway (#14141 `passport_chip_portrait_requested`), the app skips the step, and the read is never marked a facial match |
| `verifierAgent` | In-person verification by an agency's authorized employees ([verifier-agents.md](verifier-agents.md)). Waits for the pilot and its server routes (identity-idp `verifier_agents_enabled`). `EXPO_PUBLIC_LOGIN_VERIFIER_AGENT=1` turns it on in a developer's build for the browser harness; `src/release.ts` refuses a store build with it. Its two routes (`agent`, `in-person`) are in `PRODUCTION_PENDING` and guarded in the layout |
| `faceLiveness` | Amazon Rekognition, for testing only. On only with `LOGIN_FACE_LIVENESS=rekognition`, which the release scripts refuse to build with |
| `emailSignIn`, `emailSignUp` | Email and password sign-in and email sign-up (the concept's **Sign in** and **Create an account**). The store build's way in is a passkey or a digital ID (Sahil, 2026-12-31). The email-confirmation link is ignored with `emailSignUp` off |
| `accountManagement` | The later, form-by-form account client (`src/login/later/`); the cold door’s renderer draws the account pages instead |
| `deviceKey` | A sign-in key that cannot leave the phone. Not designed on the server |
| `benefitFinder` | Find benefits, USA.gov’s questions and rules answered on the phone. Off in the first build (Sahil, 2026-12-31: “remove benefits”); the code and data stay |
| `wallet`, `credentials`, `records`, `sharing`, `family`, `benefitReview`, `incomeProof`, `notifications`, `readers`, `lifeEvents` | The concept’s wallet, records, requests and readers. No server, agency or issuer backs any of them |
| `personaChooser`, `scenarios`, `handoffDemo`, `sampleAccounts`, `sampleChip`, `deepLinks` | Acted or sample. A phone build has none of them |
| `federalCards`, `verifySomeone`, `yourProofs`, `sealedFacts`, `returnAlert`, `computerSignIn`, `betweenJobs`, `medicaidPassport`, `accountClaim` | Concept ideas that need an agency to agree to something |
| `americaFont`, `satellites`, `launch`, `shootingStars` | The concept’s Home, which the production app does not have |

## Build settings that keep it honest

The release scripts read the values below from the environment of whoever builds, never from this repository. With `LOGIN_RELEASE=1` (which the scripts set), `app.config.ts` stops the build (`src/release.ts`, tested in `src/release.test.ts`) when they are missing, when the server is not `https`, with the personal placeholder identifier, with a `LOGIN_BUILD` that is not a positive whole number, or with a local, trial or liveness-test switch. The scripts also refuse each of those before prebuild.

| Variable | Required | What it is |
| --- | --- | --- |
| `EXPO_PUBLIC_LOGIN_SERVER` | Yes | The Login.gov origin, `https://…` |
| `LOGIN_LINK_DOMAIN` | Yes | The domain that serves the association files |
| `LOGIN_BUNDLE_ID`, `LOGIN_ANDROID_PACKAGE` | Yes | GSA’s own identifiers, never `com.sahillavingia.login.proposal` |
| `EXPO_PUBLIC_LOGIN_MERCHANT_ID` | Only once Apple grants Verify with Wallet | Without it the iPhone wallet button never shows |
| `LOGIN_PINNED_CA_SPKI` | Recommended | Pins the server’s certificate authorities |
| `LOGIN_PUSH`, `EXPO_PUBLIC_LOGIN_PUSH`, `LOGIN_GOOGLE_SERVICES` | Only once the alert sender exists | See [alerts-owner-checklist.md](alerts-owner-checklist.md) |
| `LOGIN_VERSION`, `LOGIN_BUILD` | Default to `1.0.0` and `1` in the scripts | Raise `LOGIN_BUILD` for every upload |
