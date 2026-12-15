# Login: the production profile

One codebase, two apps. The **concept** profile is the clickable wallet prototype this repo has always been, unchanged, and is still called “Wallet concept”. The **production** profile is a small app called **Login** that does three things against a real sign-in server: sign in, keep a sign-in key on the phone, and read a passport chip. It is a design proposal. Login.gov, GSA, the State Department, Apple and Google have not seen it, agreed to it or shipped any part of it.

Nothing in the production profile is acted. A screen talks to the server set at build time, or it says it cannot.

## Why one feature

Reading a passport chip is the one thing a browser cannot do, and it works for a person in any state, whether or not that state issues a mobile driver’s license. A person has a reason to install the app before it holds anything else. The wallet, credentials and payments stay in the concept profile for later.

## Choosing a profile

```
npm run export:web                                         # concept, as before
EXPO_PUBLIC_LOGIN_SERVER=https://idp.example npm run export:login   # production, web harness, into expo/dist/login
APP_PROFILE=production EXPO_PUBLIC_APP_PROFILE=production EXPO_PUBLIC_LOGIN_SERVER=https://idp.example npx expo prebuild   # production, native
```

`APP_PROFILE` picks the config (`expo/app.config.ts`) and `EXPO_PUBLIC_APP_PROFILE` picks it in the bundle; the config refuses to build when they differ. With neither set, everything is the concept.

The production profile has its own route folder, `expo/src/login/app`, so the wallet’s screens are not in its bundle at all. What it may import is a list in `expo/src/flags.ts`, and `expo/src/flags.test.ts` walks the import graph and fails when a production screen reaches a module that is not on it. `npm run export:login` then searches the exported bundle for strings that only the concept has (sample people, the mock inbox, the concept’s link scheme) and fails on any.

## Flags

| Flag | What it is | Concept | Production |
| --- | --- | --- | --- |
| `signIn` | Sign in with an email address, a password and a second step | on | on |
| `createAccount` | Create an account and set up a second step | on | on |
| `accountManagement` | The account page, its sign-in methods and sign out | on | on |
| `passportChip` | Read a passport chip over NFC as identity evidence | on | on |
| `deviceAttestation` | The app proves it is the real app on a real phone | off | on |
| `deviceKey` | A sign-in key that cannot leave this phone | off | on |
| `wallet` | The pocket, its tabs and the cards in it | on | off |
| `credentials` | Licenses, passes, federal IDs and the phone’s own wallet | on | off |
| `payments` | Payments from agencies and payee accounts | on | off |
| `records` | Agency records, comparisons and exports | on | off |
| `sharing` | Requests from agencies and apps, delegates and Activity | on | off |
| `family` | Children, marriage and their cards | on | off |
| `benefitReview` | The Medicaid and SNAP review | on | off |
| `incomeProof` | One answer about income, signed | on | off |
| `notifications` | Notices from agencies and the inbox | on | off |
| `readers` | Reading someone else’s mobile ID, federal card or license barcode | on | off |
| `personaChooser` | Choose a sample person | on | off |
| `scenarios` | Starts chosen by a link or a setting | on | off |
| `handoffDemo` | The acted hand-off from an agency page and the paired simulator flow | on | off |
| `sampleAccounts` | Invented accounts that fill themselves in, and the mock inbox | on | off |
| `sampleChip` | The emulated sample passport | on | off |
| `deepLinks` | Links from other apps that open a screen | on | off |

`deviceAttestation` and `deviceKey` are off in the concept because the concept never talks to a server that could check them.

In production there is no link scheme, every link from outside lands on the first screen (`+native-intent.tsx`), no screen reads a start parameter, and an address that is not one of `/`, `/flow`, `/account`, `/device`, `/passport` shows “Not here”.

## The name

In production the app’s name, home-screen label and first screen say **Login**. The concept is still “Wallet concept”. The bundle identifier is unchanged (`com.sahillavingia.walletconcept`), because changing it means new store records and signing, which this work was told to leave alone; a real release would pick its own.

What was found about the name, and what was not:

- Google Play’s policy page says an app title must be 30 characters or less. “Login” fits. ([Play Console Help](https://support.google.com/googleplay/android-developer/answer/9898842))
- Apple’s limit is also 30 characters, and Apple asks for a unique app name. That was confirmed only through secondary sources on 2026-12-15, not from the current text of the App Review Guidelines, and whether the single word “Login” is free in App Store Connect can only be learned by trying to reserve it there, which was not done.
- A one-word generic name is hard to find by search in either store. Nothing read says it is forbidden. Expect the listing to need a subtitle that says what it is.
- The Login.gov press kit says the Login.gov logo is an official mark of GSA and may not be used to imply endorsement. No record of a registered “LOGIN.GOV” word mark was found in a web search; the USPTO database was not searched. This is not legal advice. ([press kit](https://www.login.gov/docs/login-gov-press-kit.pdf))
- For that reason the production profile does not show the Login.gov shield anywhere, and its bundle check fails if the shield’s path is in the build. The word “Login” next to a sign-in server run by Login.gov would still read as theirs to most people, which is a reason only GSA could publish an app under this name.

## What a person does

1. Opens the app. **Create an account** or **Sign in**.
2. Email, the link from the confirmation email (pasted, until a link can open the app), a password.
3. **Add a second step.** “This phone” is first: the app makes a key that cannot leave the phone and registers it with the server. An authentication app and backup codes are also in the app. Other methods are named as being in a browser.
4. **Your account** → **Read your passport’s chip**. Types the passport number, date of birth and expiry date from the photo page (they are the key to the chip), holds the passport to the phone.
5. The app sends the server what the chip said. The server answers. The screen says **Identity proved** or why not.

Signing in again is email, password, then a face or fingerprint for the phone’s key.

### What the server learns from a chip read

The document security object (the issuing country’s signature over hashes of the chip’s files), data group 1 (what is printed in the machine readable zone: name, document number, nationality, date of birth, sex, expiry), data groups 14 and 15 (the chip’s public keys), how the chip was opened, and the result of the checks that the chip is not a copy. Not the photo. The server can check the country’s signature itself (`expo/src/chip/evidence.ts`); it has to take the phone’s word for the copy check, which is what attestation is for.

### Who this leaves out

- A person with no passport. Nothing in this profile helps them; they prove identity in a browser the way they do today.
- A US passport card. The reader opens cards that speak PACE with the number on the front, but that path has only run against an emulated card, and this screen asks for passport details only.
- A passport whose chip is damaged, or issued before chips.
- A phone without NFC. The screen says so and stops.
- A country whose signing certificate is not in the master lists bundled with the app (`expo/src/chip/masterlist.ts`): the signature cannot be traced, and the server should refuse.

## Security design

### The server is the one that exists

The app speaks to identity-idp’s own pages, as a browser does: it gets the page, keeps the session cookie, reads the authenticity token, posts the same form and follows the redirect (`expo/src/login/server.ts`, `steps.ts`). When a server answers JSON for the header `X-Login-App: 1`, the app uses that instead. The base address is set at build time with `EXPO_PUBLIC_LOGIN_SERVER`; the app refuses any answer that leaves that origin. See [what Login.gov would have to change](login-gov-changes.md) for the list, with the source file for each item, and for the draft of the server side.

The trade is plain. This is quicker to launch than a new API, but HTML is not a contract. Sign-in, the code steps, the device key and account creation are simple forms with stable field names. The account and sign-in-method pages are markup the app has to search, and they will break on a redesign unless the server answers JSON or has contract tests. A page the app does not recognise becomes “Continue in a browser” with the address; it is never guessed at.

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

**Recommendation, and what is built:** the key bound to the phone. The brief was “a passkey bound to the phone”, a synced passkey is by design not that, and this one needs no associated-domains file and no server change. The app builds the WebAuthn messages itself (`expo/src/login/credential.ts`) and registers through the existing `/webauthn_setup` form as a platform authenticator. Each signature needs a face or fingerprint (`biometryCurrentSet` on iPhone; a strong biometric and `setInvalidatedByBiometricEnrollment` on Android).

What that costs:

- An app that writes its own WebAuthn messages writes the origin too. The server’s origin check, which is what makes a browser passkey resistant to phishing, proves nothing here. The key is only as trustworthy as the proof that the real app made it, which is attestation.
- The `webauthn` gem checks an Android key’s attestation against one bundled Google root, so phones on a newer root would fail setup.
- The server refuses a second platform authenticator during account creation.
- A lost phone means another method. The app says so when the key is added.

No associated-domains file was added, so there is nothing to deploy. A synced passkey in the app as well would need one on the Login.gov domain; `LOGIN_PASSKEY_DOMAIN` at build time adds the entitlement.

### Attestation

On each request that changes something the app asks the server for a challenge and sends `X-Login-App-Attestation`: App Attest on iPhone, a hardware key attestation on Android (the certificate chain says the key is in secure hardware, which app made it and with what signing key, and whether the phone’s boot is verified). The header signs the method, path and a hash of the body, so it cannot be moved to another request. Format in [login-gov-changes.md](login-gov-changes.md). `attest/` is a dependency-free verifier for both.

Android uses key attestation, not Play Integrity, because the server can verify a certificate chain by itself; Play Integrity needs a Google Cloud project and a call to Google for each token.

A chip read is sent in the same way, so the server knows the copy check was run by the genuine app.

## What is real, what is tested with fixtures, what has never run

| Part | State |
| --- | --- |
| Sign-in page, wrong password, account creation without reCAPTCHA | **Run against Login.gov’s public sandbox** (`idp.int.identitysandbox.gov`) on 2026-12-15: 5 page loads, 2 posts. Sign-in was treated like a browser; account creation was refused for want of a reCAPTCHA token, and the path was stopped there. No account was created. |
| Everything past the password step: codes, the device key, account creation, account pages | Run only against this repo’s mock (`idp-mock/rails.mjs`), which serves identity-idp’s routes, field names, token and cookie behaviour as read from its source. Its markup is its own. **The real server was not run.** |
| WebAuthn messages for the device key | Verified by the mock with real signature checks, with software keys. Never verified by the `webauthn` gem. |
| Attestation verifier (`attest/`) | Tested with certificate chains made for the tests. It has never seen an attestation from a real iPhone or Android phone, or Apple’s or Google’s real roots. |
| Native module (`expo/modules/login-device`: Secure Enclave, StrongBox, App Attest, biometric prompt) | Written. The Swift that does not need Expo was type-checked with `swiftc`. **Never compiled into an app, never run on a phone or a simulator.** The Kotlin was not compiled at all. |
| Passport reader (`expo/src/chip`) | Tested against an emulated chip. **Never read a real passport.** |
| Sending a chip read | Tested against the mock’s endpoint with the emulated chip. No real server has such an endpoint, the server draft included. |
| The production app’s screens | Driven in a browser at 390×844 and 390×664 against the mock, with a browser key standing in for the phone’s. The passport screen there says the device has no reader. |
| A native build of the production profile | **Not done.** The machine had 1.2 GB free and a build needs about 5 GB. |

## Launch checklist

Before anyone could use this:

1. Login.gov agrees to it. Everything in [login-gov-changes.md](login-gov-changes.md): above all something in place of reCAPTCHA, without which nobody can create an account in the app.
2. Build it. `npx expo prebuild` with the production variables, then a Release build. Fix what the first compile of `login-device` turns up.
3. Keep the concept’s native modules out. `expo/modules/id-verifier` and `wallet-demo` are linked into every build by autolinking; add them to `expo.autolinking.exclude` for a production build. Not done here.
4. Run on a real iPhone and a real Android phone: make a key, sign in with it, fail the biometric, add a fingerprint and see the key refuse.
5. App Attest: turn on the capability for the app identifier. The plugin `expo/plugins/with-login-device.js` writes the entitlement (`production`, or `development` with `LOGIN_APP_ATTEST_ENVIRONMENT`). Give the server the app identifier and Apple’s App Attest root.
6. Android: give the server the package name, the signing certificate digest and Google’s hardware attestation roots, and decide what to do with phones that only have a software keystore.
7. Read real passports, several countries, old and new chips, and a US passport card.
8. A server endpoint for the chip read, with its own passive authentication and a current master list.
9. Its own bundle identifier, icon and store records. An accessibility pass with VoiceOver and TalkBack. A privacy policy, and the NFC and Face ID purpose strings reviewed.
10. TestFlight: an App Store Connect record, a distribution certificate and profile with the NFC tag reading and App Attest capabilities, `eas build -p ios --profile production` or an Xcode archive, then upload. Play: a Play Console record, an upload key, an `.aab`, internal testing first. None of this was started, and no account, record or signing setting was touched.
