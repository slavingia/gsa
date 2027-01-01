# America: the production profile

The production app was called Login until 2026-12-30 and is now America, and says Login with America where a person reads its name. Its routes, guards and bundle check did not change. What the store build turns on is in [launch-flags.md](launch-flags.md), and the way to the stores is in [go-live.md](go-live.md). Older paragraphs below still say Login for the app.

One codebase, two apps. The **concept** profile is the clickable wallet prototype this repo has always been, unchanged, still called “Wallet concept”. The **production** profile is a small app called **Login** that proves who a person is to Login.gov, with the ID in their phone’s wallet or the chip in their passport. It has two front doors. Most people arrive from the website, part-way through signing in to something, and the app hands the result back. Someone who finds it in a store and opens it cold signs in with a passkey or continues with their digital ID (a wallet ID, or a passport chip), which signs them in or makes their account. There is no email and no password in the store build.

**Login.gov the website is where you sign in and manage your account. The app is how you prove who you are with your passport or your wallet ID.**

What this does not claim: the website can ask for the same wallet IDs directly in a browser, with no app, wherever the browser supports it. The app’s own contribution is the passport chip, which a browser cannot read, and attestation of the device.

It is a design proposal. Login.gov, GSA, the State Department, Apple and Google have not seen it, agreed to it or shipped any part of it.

## Two front doors

| | Arriving from the website | Opened cold |
| --- | --- | --- |
| Who | Most people: they are signing in to an agency, Login.gov asks them to verify, and offers the app | Someone who found the app in a store |
| Welcome | The wallet button where it can work, and **Scan your passport** | **Sign in with a passkey**, “or”, **Continue with your digital ID**, then **Or scan your passport**. No email or password (`emailSignIn`, `emailSignUp` are off) |
| Account | Already signed in, in the browser. The app never sees a password | Found or made from the digital ID, with no email and no password; a passkey is offered right after, so next time is one tap |
| The other verification steps (agreement, Social Security number, checking information, phone or letter, password again, personal key) | On the website, as today | In the app, drawn from the server’s description of each page |
| Ends | **Return to your browser** | **Identity verified**, or **Almost verified** while a letter or a Post Office visit is pending |
| Account | On the website | Sign-in methods, delete account and sign out, in the app |

The second door is drawn by one renderer from page descriptions the server sends, so the app holds no copy of Login.gov’s forms; [login-gov-changes.md](login-gov-changes.md#opened-cold-sign-up-sign-in-and-verify-inside-the-app) says what the descriptions must carry. **It has only run against this repo’s mock.** Login.gov’s public sandbox refused account creation from a client with no reCAPTCHA token, so in-app sign-up depends on Login.gov accepting attestation in its place. Everything a person types (email, password, phone number, Social Security number) goes to the same Login.gov endpoints its own pages post to.

**No web views and no browser.** Every step on the second door is a native screen: face or touch unlock through the system’s passkey sheet, the Post Office search, the barcode, the state ID and address, the letter and its code, sign-in methods and deleting the account. The rules of use and the privacy statement are on www.login.gov, which the server marks as outside links: the app does not open them and shows the address as text until Login.gov publishes them as text ([what is asked](login-gov-changes.md#rules-of-use-and-privacy-the-two-links-that-would-leave-the-app)). PIV/CAC is the one method not offered; the sign-in screen says to use the website for it, and [login-gov-changes.md](login-gov-changes.md#pivcac-what-a-phone-app-could-do-and-why-it-is-not-offered) says what a native path would take. What the server must send for each is in [the same file](login-gov-changes.md#no-browser-for-any-step).

The cold welcome also has **Find benefits**, which needs no account and no server: [benefits.md](benefits.md).

The cold welcome says in one line under the digital ID button that a new person’s digital ID makes their account, with no password. With `digitalIal2` on and the server asking for it, a Social Security number screen follows the digital ID, then the phone step, then a passkey, and the account is verified with no document photos. A wallet ID needs no selfie; a passport chip takes one face picture first (`passportSelfie`), which the server compares with the chip's photo, because NIST SP 800-63A-4 does not let a chip read alone tie the passport to the person. Part of the server side is drafted and none of it is merged: see [where the drafts differ](login-gov-changes.md#where-the-drafts-differ) and [launch-flags.md](launch-flags.md).

## Why the passport chip

Reading a passport chip is the one thing a browser cannot do, and it works for a person in any state, whether or not that state issues a mobile driver’s license. A person has a reason to install the app before it holds anything else. Its sign-in is Login.gov’s own pages, described as data and drawn natively, so there is still one place where sign-in is defined and nothing to keep in step. The wallet and credentials stay in the concept profile for later.

## What a person sees

The app is named **Login with America** (the mark reads “Login with”, the flag and “America”) and has its own look, light or dark as the phone is (2026-12-30): America’s warm white page and navy ink by day, its night navy and ivory in dark mode, and its mark, the flag and the name. It has no seals. (The first version was denim with the Login.gov wordmark and four agencies’ seals; both are gone.) Screens carry a title, at most one short line and one primary button; the explaining is in this document.

The welcome follows the IRS app’s welcome, as the concept’s does: the mark in the middle of the launch screen, then a column no wider than 345 points with the mark, a filled button, “or”, and an outlined button. On a cold start the launch screen (`expo-splash-screen`, the mark 240 points wide on the light page, or in white on the dark one) hands over to the same wordmark drawn by the app in the same place; after a beat it travels to its place above the buttons and shrinks to 220 points, and the buttons, the seals and the caption come in after it in a short stagger while the buttons settle under it. With Reduce Motion on, the app cuts to the final layout. It plays once per cold start.

What that gave up from the earlier version of these screens: the stitched second button and the glossy raised buttons, which did not sit with this layout. The drawn passport stays.

1. On the website, signed in, they reach the page that asks which ID to use and choose the app. The page shows a link and a code to scan, good for 15 minutes, and waits.
2. The link opens the app on its welcome, with the session attached. It carries only a short-lived session reference, the way the website’s existing phone hand-off does (`idv/hybrid_handoff`, `DocumentCaptureSession`).
3. **Scan your passport**, and above it, where it can work, **Verify with Apple Wallet** on an iPhone or **Verify with Google Wallet** on Android. The browser stand-in says **Use Apple Wallet** for iPhone.
4. The passport opens to a drawn photo page with the two lines at its foot outlined. Only when it has finished opening does the app ask for the camera: if the person has not yet decided, one button, **Turn on camera**, brings up the system’s question; if they have allowed it, the camera starts; if they have refused, the typed fields open with “Camera is off. Type the details.” The camera view is then the main thing on the screen, with the open passport small above it. **Type it instead** opens fields for the passport number, date of birth and expiry date. When the camera finds the lines the app says **Found it**, the pages turn through to the back of the book, and a phone outline comes to rest on the back cover. They tap **Read the chip**; the tap is kept so the person has the phone in place before the system’s reader sheet comes up. The screen says **Reading passport chip**; the book lies open and still above the sheet and the phone outline shows the percentage.
5. The app sends the chip’s signed files and its signature to the server, with proof that the real app on a real phone sent them.
6. If the server asks for it, **Now your face**: the app prompts a few head turns in a random order, takes one picture and sends it. The server compares it with the passport photo and decides. A refusal offers another try or finishing without it.
7. When the chip has been read the app says **Chip read**, “You can lift your phone”, the phone outline lifts away, and the book waits open while the evidence is sent and checked. Only when the server accepts it do the pages fan back, the cover shut and the chip mark light inside two rings, under **Chip accepted**. A refusal, or a read that fails, shuts the book with no light, and the failure screen follows. A cancelled read leaves the book open. After a chip-only success the app says **Return to your browser** and the shut passport gets its stamp. Under it, where the server offers one, **Use Face ID next time** makes a passkey, which the browser then confirms. The waiting page carries on by itself.

Three paths come out of this, and what each proves is in [login-gov-changes.md](login-gov-changes.md#what-each-path-proves): a wallet ID alone; a chip read with a face picture; a chip read alone. No screen names a level.

Opened cold, with no link, the app shows **Sign in with a passkey** and **Continue with your digital ID** (the concept profile keeps **Sign in** and **Create an account**). A link that has expired, a refused read and a phone with no NFC all end with a way back to the website; no screen is a dead end.

### The wallet button has never asked a real wallet

It is the first button because that is the design the app is heading for. A wallet ID is a path of its own: it goes to its own address and can verify a person without the passport. Nothing real backs it today: there is no Apple entitlement and no registration with Apple or Google. Neither company has seen this or agreed to anything.

**iPhone: Apple’s own button, shown only when it can work.** The app renders PassKit’s `PKIdentityButton` as a native view (`expo/modules/login-device/ios/WalletButtonView.swift`) and its press runs the `PKIdentityAuthorizationController` request. What Apple’s documentation says, and what the app does with it:

| Apple says | The app |
| --- | --- |
| “If the current device can’t return the identity information you request, don’t display a Verify with Apple Wallet button”, and be ready with a fallback (Human Interface Guidelines, Wallet, Identity verification) | The button is hidden unless the server advertised the format and `canRequestDocument` returned true. “Scan your passport” is the fallback and becomes the only button. **This replaces the earlier choice** of showing the button and falling through |
| Use the “Verify with Apple Wallet” label when the flow completes without further steps and the other labels do not fit, “an app that helps people sign up for a government service” | Label `.verify` |
| The button is always white letters on black; the outlined style is for dark backgrounds; `cornerRadius` may be matched to nearby buttons | Style `.blackOutline`, corner radius 18 to match “Scan your passport” |
| The app must carry a purpose string (`NSIdentityUsageDescription`) or every request fails | Set in `expo/app.config.ts` for the production profile |

Apple’s guidelines, as read on 2026-12-15, give no minimum size or clear space for this button. The app gives it the full width of the column and 60 points of height, the same as the button under it; the SDK also has a multi-line form it uses by itself when space is short.

So an iPhone build today shows one button, “Scan your passport”, because no server advertises the format.

**Android: always shown.** Google’s overview says its API cannot tell whether a person has a wallet or an ID, and to always provide a visible entry point. So “Verify with Google Wallet” is always shown, and when the server has not advertised a request it says in one line that the wallet isn’t available yet and goes on to the scan. Google publishes no button asset for this feature (its brand page covers only the relying party’s logo), and it recommends a generic label such as “Verify with digital ID” because other wallets may answer. The label here names Google Wallet because that was asked for; no Google logo is drawn.

**Browser.** A browser cannot draw Apple’s SDK button. Apple’s pages for requesting an ID on the web were read and give no button artwork or terms for reproducing it, so the browser build draws a plain stand-in: black, a light outline, the same words, no Apple artwork. It is labelled a stand-in to assistive technology and here. It appears only when the mock is started with `MOCK_DIGITAL_ID=1`, and what it does is acted.

Where a server does advertise a format, the wallet’s answer is sent alone to `/api/verify/digital_id`.

The exact requests are in [login-gov-changes.md](login-gov-changes.md).

### Tying the person to the passport

A chip read proves the passport is genuine. It does not prove the person holding it is the person in it. So after a chip read the server may ask for a face picture, which it compares with the portrait from the chip. The app never calls a face service and holds no credentials for one; it takes the picture, sends it once to the Login.gov server it was built for, and keeps nothing. Which service does the comparing and the liveness judgment is Login.gov’s choice, and [face-match-vendors.md](face-match-vendors.md) sets out the options without choosing. One of them, Amazon Rekognition, is built end to end for a trial behind a flag that is off by default, the one case where the app is handed a narrow vendor credential: [face-match-rekognition.md](face-match-rekognition.md).

The head-turn prompts the app runs are a deterrent and a record, not presentation attack detection. The server’s rule is that a match with no liveness judgment of its own does not pass. Whether and where collecting a face picture raises obligations under state biometric laws is a question for GSA’s counsel.

None of the camera, face or passkey code has run on a phone.

### Who this leaves out

People with no passport, or one without a chip the app can read. Phones without NFC. And today the server draft’s issuing-source check passes only U.S. passports.

## Choosing a profile

```
npm run export:web                                         # concept, as before
EXPO_PUBLIC_LOGIN_SERVER=https://idp.example npm run export:login   # production, browser harness, into expo/dist/login
APP_PROFILE=production EXPO_PUBLIC_APP_PROFILE=production EXPO_PUBLIC_LOGIN_SERVER=https://idp.example LOGIN_LINK_DOMAIN=idp.example npx expo prebuild   # production, native
```

`APP_PROFILE` picks the config (`expo/app.config.ts`) and `EXPO_PUBLIC_APP_PROFILE` picks it in the bundle; the config refuses to build when they differ. With neither set, everything is the concept. `LOGIN_LINK_DOMAIN` adds the associated domain and the Android link filter for `/verify/passport_chip`.

The production profile has its own route folder, `expo/src/login/app`, so the wallet’s screens are not in its bundle at all. What it may import is a list in `expo/src/flags.ts`, and `expo/src/flags.test.ts` walks the import graph and fails when a production screen reaches a module that is not on it, including the code kept for later. `npm run export:login` then searches the exported bundle for 16 strings that only the concept or the later code has and fails on any.

A phone build has nothing acted in it. The browser build is a test harness: a browser cannot reach a chip, so it reads an emulated test chip with the same reader and says so on the screen.

## Flags

`expo/src/flags.ts`. Each is a boolean per profile, fixed at build time.

| Flag | Production | Concept | What |
| --- | --- | --- | --- |
| `appHandoff` | on | off | Arrive from the website by a link that names a short-lived session, and hand the result back |
| `passportChip` | on | on | Read a passport chip over NFC |
| `deviceAttestation` | on | off | The app proves it is the real app on a real phone |
| `walletId` | on | off | Share an ID from the phone’s wallet, as a path of its own, only where the server offers a request |
| `mrzCamera` | on | off | Read the photo page’s two lines with the camera in place of typing. iPhone only; Android types |
| `selfie` | off | off | On the hand-off from the website, take one face picture after a chip read when the server asks. Off in the first production build |
| `passkey` | on | off | Offer a passkey after verifying, held by the server until the browser confirms it. iPhone only |
| `passkey` (sign-in) | on | off | **Sign in with a passkey** on the cold welcome: a discoverable passkey, no email. iPhone; Android has no assertion in the native module yet and says so |
| `digitalIdSignIn` | on | off | **Continue with your digital ID** on the cold welcome: a wallet ID, or a passport chip, signs the person in or makes their account |
| `digitalIal2` | on | off | After a cold digital ID, a Social Security number screen, then the phone step: verified with no document photos. Only when the server answers `next: ssn` |
| `passportSelfie` | on | off | Opened cold, a passport chip read is followed by one face picture in the app's camera screen, posted to `/verify/digital_evidence/selfie`, before the number. A wallet ID never sees it |
| `emailSignIn`, `emailSignUp` | off | on | Email and password sign-in and email sign-up. Off in the store build; any page or link that leads to those forms goes back to the welcome |
| `formsClient` | on | off | The renderer that draws any page the server describes (`expo/src/login/pages.ts`, `render.tsx`): sign-in, sign-up and every verification step |
| `benefitFinder` | on | off | Find federal benefits by life event, with USA.gov’s questions and rules, answered on the phone ([benefits.md](benefits.md)) |
| `accountAlerts` | on | off | Alerts when the account is signed in to or changed, with nothing about the person in the alert ([alerts.md](alerts.md)). Shown only in a build made with `LOGIN_PUSH=1` and `EXPO_PUBLIC_LOGIN_PUSH=1` |
| `accountManagement` | off | on | Changing email, password and sign-in methods. The app draws only **Sign out**; the rest is on the website |
| `deviceKey` | off | off | A sign-in key that cannot leave the phone (`expo/src/login/credential.ts`). Next step |
| `wallet`, `credentials`, `records`, `sharing`, `family`, `benefitReview`, `incomeProof`, `notifications`, `readers` | off | on | The wallet concept |
| `personaChooser`, `scenarios`, `handoffDemo`, `sampleAccounts`, `sampleChip`, `deepLinks` | off | on | Sample people, acted flows and the concept’s links |

Sign-in inside the app brings back two problems the hand-off avoids: the reCAPTCHA check on account creation, which an app cannot pass, and the edge rules in front of the application, which are not in the repository. [login-gov-changes.md](login-gov-changes.md#the-list) says what Login.gov would have to change.

## The name

In production the app’s name, home-screen label and first screen said **Login** until 2026-12-30; they now say **Login with America**, with the flag as the icon and no agency seals. The concept is still “Wallet concept”. The bundle identifier is unchanged (`com.sahillavingia.walletconcept`), because changing it means new store records and signing, which this work was told to leave alone; a real release would pick its own.

What was found about the name, and what was not:

- Google Play’s policy page says an app title must be 30 characters or less. “Login” fits. ([Play Console Help](https://support.google.com/googleplay/android-developer/answer/9898842))
- Apple’s limit is also 30 characters, and Apple asks for a unique app name. That was confirmed only through secondary sources on 2026-12-15, not from the current text of the App Review Guidelines, and whether the single word “Login” is free in App Store Connect can only be learned by trying to reserve it there, which was not done.
- A one-word generic name is hard to find by search in either store. Nothing read says it is forbidden. Expect the listing to need a subtitle that says what it is.
- The Login.gov press kit says the Login.gov logo is an official mark of GSA and may not be used to imply endorsement. No record of a registered “LOGIN.GOV” word mark was found in a web search; the USPTO database was not searched. This is not legal advice. ([press kit](https://www.login.gov/docs/login-gov-press-kit.pdf))
- The production profile now uses the Login.gov wordmark and the four agency seals, as the concept does. That makes the point sharper: only GSA could publish an app that looks like this, and the agencies’ seals are theirs. In this repo it remains a design proposal that nobody at those agencies has seen.


## Security design

### The hand-off

The link carries a UUID and nothing else. The app asks the server for a nonce for that session, and the nonce is held in the cookie of the client that asked, so a second client that learns the nonce cannot use it. The first client to ask claims the session: another client is answered `409` and told the link was opened on another phone, and the app refuses a link whose read was already accepted. The nonce is single-use and lasts five minutes. The answer to the app carries no personal data: the name and date of birth go to the website’s signed-in session, never back to the phone.

### Attestation

The chip read is sent with `X-Login-App-Attestation`: App Attest on iPhone, a hardware key attestation on Android (the certificate chain says the key is in secure hardware, which app made it and with what signing key, and whether the phone’s boot is verified). The header signs the nonce, the method, the path and a hash of the body, so it cannot be moved to another request or another read. `attest/` is a dependency-free verifier for both.

This matters because of the copy check. The server can check the country’s signature itself. Of the checks that the chip is not a copy, it can judge one: for Active Authentication the reader derives the chip’s challenge from the nonce and forwards the signature (`boundActiveAuthentication`, on in the production profile), so the server verifies it alone and ignores what the app says about it. Chip Authentication, and the Chip Authentication mapping of PACE, can only be run by the phone, and the server has only the app’s word for them. Attestation is what that word rests on. A chip that offers no copy check at all is refused with its own code unless Login.gov turns a setting on; the one U.S. passport read so far is such a chip ([passport-readiness.md](passport-readiness.md)).

Android uses key attestation, not Play Integrity, because the server can verify a certificate chain by itself.

### IDs in the phone’s wallet

A wallet ID made from a passport already tied a face to that passport when it was set up, which is the thing the chip read lacks. The app can send one with the chip read. In the server draft it is recorded only and changes nothing.

| | Apple Wallet: Digital ID | Google Wallet: ID pass |
| --- | --- | --- |
| Made from | A U.S. passport: chip read plus a selfie and liveness check at setup (Apple’s announcement, read through search results) | A U.S. or UK passport: chip scan plus a video of the face ([Google Wallet Help](https://support.google.com/wallet/answer/15284332)) |
| Approval each time | Face ID or Touch ID | The phone’s screen lock |
| An app asks through | PassKit Verify with Wallet, `PKIdentityPhotoIDDescriptor`, iOS 26.0 and later | Credential Manager with OpenID4VP ([Google’s guide](https://developers.google.com/wallet/identity/verify/accepting-ids-from-wallet-online)) |
| A website asks through | Safari’s Digital Credentials API | Chrome’s Digital Credentials API |
| The verifier must | Hold an Apple entitlement and merchant identifier for apps, and an Apple-issued certificate for the web | Send Google’s onboarding form, accept its terms, and sign requests with a certificate Google signs |
| Written here | Swift, type-checked against the iOS 26.5 SDK. Never run | Kotlin against `androidx.credentials` 1.5.0. Not compiled: no Android SDK on this machine |
| Not confirmed | That a passport-derived Digital ID releases the document number, which matching it to the chip needs | The same for the ID pass; and that the names in the Kotlin match the released library |

Google’s help page also says an ID pass is not a government-issued ID. Who each reaches: people with a U.S. passport and a recent iPhone, or a U.S. or UK passport and an Android phone with Google Wallet, who chose to set one up. No count of either was found.

Later, not in this version: Samsung Wallet. It holds U.S. state driver’s licenses, not an ID made from a passport, and this app is about the passport. It also answers through its own relying-party kit and partner onboarding, not Credential Manager.

### Who the app is for, once Digital IDs exist

For a person who has a wallet ID, reading the chip again is redundant, and the website can ask the wallet straight from the browser with no app at all. So wallet IDs do not give the app its reason to exist. The order to try things in, on both platforms:

1. The website asks the wallet through the browser’s Digital Credentials API, where the browser has it and the person has an ID. No app.
2. Otherwise the website hands off to the app for a chip read. This is everyone with a chipped passport and no wallet ID, and anywhere the server wants the State Department’s own signature and not a wallet vendor’s.
3. Inside the app, a wallet ID is an optional addition for someone who turns out to have one.

How NIST SP 800-63A-4 ranks a passport chip read against a wallet credential was not established from what was read, so this page does not claim a level for either.

**Recommendation.** Ship the chip read with attestation as the app’s one feature, and say plainly that it is document evidence until the person can be tied to it. Put the effort for binding into the website: a vendor comparison against the chip’s photo if a vendor offers one, and wallet IDs asked from the browser. Keep the wallet step in the app dormant.

### A key bound to the phone

“Passkey” means two different things, and they are not the same strength.

| | Synced passkey | Key bound to the phone (built) |
| --- | --- | --- |
| Made by | The phone’s passkey manager | The app, in the Secure Enclave or StrongBox |
| Leaves the phone | Yes. Apple syncs passkeys through iCloud Keychain; Google Password Manager syncs them across devices on the same Google account | No. The private key cannot be exported |
| WebAuthn flags | Backup eligible and backed up are set | Both are 0 |
| NIST SP 800-63B-4 | Allowed at AAL2, not at AAL3, because syncing breaks the non-exportable key rule | Meets the non-exportable key rule; AAL3 has other requirements too |
| Lost phone | The passkey is on the person’s other devices | Gone. The person signs in another way |
| Server needs | An associated-domains file on the Login.gov domain, and for Android a second accepted origin | Nothing new |

Sources: Apple, [Passkeys](https://developer.apple.com/passkeys) (“synced with iCloud Keychain”); Google, [Manage passkeys in Chrome](https://support.google.com/chrome/answer/13168025); NIST, [SP 800-63B-4, syncable authenticators](https://pages.nist.gov/800-63-4/sp800-63b/syncable) and [the final PDF](https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-63B-4.pdf) (July 2025); W3C, [Web Authentication Level 3](https://www.w3.org/TR/webauthn-3/) for the backup flags. The NIST pages were read through search results on 2026-12-15; check the conditions for syncable authenticators at AAL2 in the PDF before relying on them. Neither Apple nor Google offers an app a way to ask the system passkey manager for a passkey that stays on one device.

**Recommendation, and what is written:** the key bound to the phone, for the later step when the app signs people in. The brief was “a passkey bound to the phone”, a synced passkey is by design not that, and this one needs no associated-domains file and no server change. The app builds the WebAuthn messages itself (`expo/src/login/credential.ts`) and registers through the existing `/webauthn_setup` form as a platform authenticator. Each signature needs a face or fingerprint (`biometryCurrentSet` on iPhone; a strong biometric and `setInvalidatedByBiometricEnrollment` on Android).

What that costs:

- An app that writes its own WebAuthn messages writes the origin too. The server’s origin check, which is what makes a browser passkey resistant to phishing, proves nothing here. The key is only as trustworthy as the proof that the real app made it, which is attestation.
- The `webauthn` gem checks an Android key’s attestation against one bundled Google root, so phones on a newer root would fail setup.
- The server refuses a second platform authenticator during account creation.
- A lost phone means another method. The app says so when the key is added.

No associated-domains file was added, so there is nothing to deploy. A synced passkey in the app as well would need one on the Login.gov domain; `LOGIN_PASSKEY_DOMAIN` at build time adds the entitlement.


## What is real, what is tested with fixtures, what has never run

| Part | State |
| --- | --- |
| The hand-off loop: website page, link, app, chip read, attested send, website carries on | Run in a browser at 390×844 and 390×664 against this repo’s mock (`idp-mock/rails.mjs`), with an emulated chip. **No real server has these routes.** The server drafts’ own specs pass under Rails (changed files only, 15 December 2026); the drafts have not been run against this app |
| Passport reader (`expo/src/chip`) | Tested against an emulated chip and the standard’s worked example. In the concept build it read one real U.S. passport on an iPhone on 2026-12-15 (issue #13). The production profile’s screens have never run on a phone |
| The server-side check of a chip read (`expo/src/chip/evidence.ts`) | Tested with the emulated chip and its test country certificate. The mock itself does not check the country’s signature |
| Attestation verifier (`attest/`) | Tested with certificate chains made for the tests. It has never seen an attestation from a real phone, or Apple’s or Google’s real roots |
| Native module (`expo/modules/login-device`) | The Swift compiles into a Release build for the iPhone simulator, including the camera view, text and face detection and passkey code. Attestation, NFC, camera, wallet and passkey calls **have never run**: the simulator has none of them. The Kotlin was not compiled at all |
| Reading the photo page | The parsing is tested (the standard’s specimen, invented documents, every single-character corruption of a line). Apple’s text recognition was run on this Mac against 18 drawn pages and its output is a fixture. **The camera has never been pointed at a passport** |
| Face picture | The prompts and transcript are tested. The mock plays the server’s outcomes. In the browser harness the face is a drawing, labelled. No face was ever captured or compared |
| Passkey | Hand-off door: acted in the browser harness. Cold door: set-up and sign-in run in the browser harness and tests with a software key that the mock genuinely verifies (attestation and assertion). The Swift for the system request (`Passkey.swift`, create and assert) compiled into the simulator build; the later change that passes exclusions and the verification preference has not been compiled. No passkey was ever made on a phone or a simulator; it needs Login.gov’s domain |
| In person, by mail, account deletion, sign-in methods, documents | Run in the browser harness and tests against the mock. The barcode encoder is checked bar for bar against a second implementation for two values; **no scanner has read one off a screen** |
| Find benefits | The rules are tested against USA.gov’s own tables; the screens have run in a browser at both sizes in English and Spanish ([benefits.md](benefits.md#what-has-run-where)). **Never on a phone** |
| Alerts | The token's life and the payload are tested against the mock server over HTTP; the screens have run in a browser at both sizes with the phone's parts acted. No token from Apple or Google, no delivered alert, no tap, no badge, no Face ID before the list: nothing has run on a phone ([alerts.md](alerts.md#what-has-run-where)) |
| PIV/CAC | Not built, by decision. Researched from Apple’s documentation only |
| Wallet step | Acted in the browser harness, labelled. No wallet was ever asked |
| Server side | Three draft pull requests in a fork, linked from [login-gov-changes.md](login-gov-changes.md). Their new and changed specs pass under Rails (15 December 2026); the full suite, feature specs and the front-end script have not run |
| Sign-in inside the app (later, flagged off) | Its client was tried against Login.gov’s public sandbox on 2026-12-15 and stopped at account creation, which needs a reCAPTCHA token. No account was created |
| Opened cold: create an account, sign in, verify | Run in a browser at 390×844 against the mock, start to finish, and in tests that answer each page by its labels alone. **Never against a real Login.gov server**, where the page descriptions it needs do not exist yet and account creation needs reCAPTCHA. On the iPhone simulator (16 December 2026) the cold welcome, sign in, create an account, how to verify, the Social Security number step, the account, sign-in methods, delete account and the rules of use were opened by launch argument against the mock and looked at, at the default and the largest text size: the email keyboard and the password bar on sign-in, the number pad on the Social Security number. Two things were found and fixed there: text inside fields scaled past its labels, and wrapped button labels were not centred. **Not done on the simulator:** tapping through a flow (it was driven by launch arguments, one page at a time), VoiceOver, a one-time code arriving by message, a saved password being filled, a passkey |
| A native build of the production profile | Done for the iPhone simulator, unsigned, on 2026-12-16, including the cold door, the renderer and the passkey assertion, and launched there against the mock. The last two script changes (field text scaling, button label alignment) were put into that build by replacing its script bundle, not by a second full build, which ran out of disk. Built in full again later that day at the passport hardening (redirect refusal, the cover, the failure screens, the trial build): the default build and the trial build (`LOGIN_TRIAL=1`) both compiled and launched on the simulator, the trial one under its own bundle id with file sharing on. Pinning was not exercised, because no pins are set. **No build for a phone, no signed build, no Android build** |

## Launch checklist

What stands between this branch and a person using it, with who can do each. How to build is in [build.md](build.md); Android is in [android.md](android.md); the store drafts are in [store/](store/README.md).

| # | What | Owner |
| --- | --- | --- |
| 1 | Decide to do it at all, the app’s name and icon, and which of the three paths to offer | Login.gov |
| 2 | Which identity level a chip read alone lands at, and whether a wallet ID alone meets Login.gov’s policy for IAL2 | Login.gov policy |
| 3 | Build the server side: the three fork drafts as a starting point, run their specs, security review | Login.gov engineering |
| 3a | For the cold door: page descriptions (version 2) on sign-in, sign-up and the verification controllers; attestation accepted in place of reCAPTCHA; the capture session on the document step; `webauthn`, `lookup` and `barcode` on the descriptions and the app’s origin accepted for passkeys; in-person, by-mail, account and document pages described. No browser link: that request is withdrawn | Login.gov engineering and its security team |
| 4 | Serve `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` (app links and passkeys) | Login.gov engineering |
| 5 | Choose the face-match and liveness vendor, with a privacy impact assessment and counsel’s view on biometric laws and retention | Login.gov, GSA privacy office and counsel |
| 6 | Country signing certificates and revocation lists from a source whose terms allow it | Login.gov engineering, with the State Department |
| 7 | App ID under GSA’s team with NFC tag reading, App Attest and associated domains; signing certificates and profiles | GSA’s Apple Account Holder |
| 8 | Request the Verify with Wallet entitlement and a merchant identifier | GSA’s Apple Account Holder, then Apple |
| 9 | Google Wallet relying-party onboarding; Play Console record; Play Integrity | GSA’s Play account owner, then Google |
| 10 | First build on a real iPhone; read real passports of several issue years; point the camera at them; try the face step and a passkey | Login.gov engineering, or the user with a development team of their own for a first look |
| 11 | Android: compile the module, write the camera and passkey parts or ship without them, test on a phone | Login.gov engineering |
| 12 | VoiceOver and TalkBack pass; translations; a conformance report | Login.gov accessibility and content |
| 13 | Privacy policy, store listing text, privacy answers, export classification | GSA privacy office, communications and counsel |
| 14 | Permission to show each agency’s seal, or remove them | Login.gov with each agency |
| 15 | A staging server and review account for app review, with a recording | Login.gov engineering |
| 16 | App review | Apple, Google |
| 16a | Find benefits: GSA’s agreement to ship USA.gov’s benefit finder data in the app; a reviewer for the Spanish lines; run the freshness check before each release; open by hand the agency pages that refuse a script | USA.gov and Login.gov content teams |
| 16b | Alerts: everything in [alerts-owner-checklist.md](alerts-owner-checklist.md) (APNs key, Firebase project, entitlement, store forms, real phones) | Owner |
| 17 | Decide whether to merge this pull request, and whether to raise any of it with Login.gov | The user |
