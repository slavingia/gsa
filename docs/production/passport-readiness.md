# The passport path: what stands between it and real people

The path: a person on the website (or one who opened the app cold) reaches the app, the camera reads the two lines at the foot of the photo page, the phone reads the chip, the server checks it, then optionally a face picture and a passkey, and the result goes back to the website.

This page lists everything between that path and a build Login.gov could put in front of people. Audited at `701d995` on 2026-12-16, then updated as items were closed; each row says how it was verified. Nobody at Login.gov, GSA, Apple or Google has reviewed any of it.

## The one thing only you can do

Everything below was checked in tests, a browser and at most a simulator. The default build and this trial build both compiled and launched on the iPhone simulator on 2026-12-16 (the trial one as `com.sahillavingia.login.trial`, with file sharing on), so the command in step 1 is known to work up to the point where a phone is needed; signing for a device and everything after it is untested. A simulator has no NFC radio, no camera and no App Attest. **One read of your own passport on your own iPhone** settles more open rows on this page than anything else. It takes about ten minutes. It installs a second app beside the concept app; it does not replace it.

The build is a *trial* build: it talks to no server. The phone plays the server’s checks itself, so nothing about your passport leaves the phone, and the only thing written is a result file with no personal data in it.

1. Plug in the iPhone, unlock it, and from the repo:

   ```
   cd expo && npm ci
   APP_PROFILE=production EXPO_PUBLIC_APP_PROFILE=production \
   LOGIN_TRIAL=1 EXPO_PUBLIC_LOGIN_TRIAL=1 \
   LOGIN_BUNDLE_ID=com.sahillavingia.login.trial \
   LOGIN_APP_ATTEST_ENVIRONMENT=development \
   npx expo run:ios --device --configuration Release
   ```

   Pick your phone when asked. If Xcode asks for a team, open `expo/ios/America.xcworkspace`, choose your team under Signing & Capabilities, and run the command again. The bundle id is new, so the concept app (`com.sahillavingia.walletconcept`) stays as it is. The team needs NFC Tag Reading; App Attest is optional and the result file records whether it worked.

2. Open **America** on the phone. The welcome says “For this trial build”. Tap **Scan your passport**. The passport opens to **Scan the photo page**, then asks for the camera (**Turn on camera** the first time).
3. Frame both bottom lines in the camera view. Look for **Found it** within a few seconds in ordinary room light. If it does not find them in twenty seconds, tap **Type it instead** and note that it failed.
4. Check for “Trial build. Nothing leaves this phone.” The pages turn to the back of the book. Rest the phone on the back cover and tap **Read the chip**. Keep still through the system sheet. The drawing shows progress on the phone. If it says “No passport found”, it will ask for the photo page next; try that, and note **where on the book the chip actually read** (back cover, photo page, front cover, and which end of the phone). On success the app says **Chip read**, then the passport closes and its chip mark lights.
5. Do it twice more with deliberate faults, to see the error screens on a real radio: pull the passport away halfway through (expect “The passport moved”), and type a wrong date of birth (expect “The chip did not open”). Each should offer a way to try again.
6. Send back the result file. It is in the Files app under On My iPhone, America (`passport-read-result.json`, rewritten after every try), or pull it over the cable:

   ```
   xcrun devicectl device copy from --device <your phone’s name> \
     --domain-type appDataContainer --domain-identifier com.sahillavingia.login.trial \
     --source Documents/passport-read-result.json --destination ./passport-read-result.json
   ```

**What the file holds:** the app and iOS version and phone model; how the lines were found (camera or typed) and how long that took; how the chip was opened (BAC or PACE, cipher and curve); which data groups the chip lists by number; each copy check by name with pass or fail; whether each hash matched, the signature held and the signer chained to a country certificate; whether the document is in date (yes or no); whether App Attest made a key and an assertion; every error class met on the way; and the time each step took. **What it never holds:** the name, the document number, dates, the country, the photo, any data group’s contents, the security object, any certificate, or any key. A test in `expo/src/login/passport.test.ts` fails if a field outside that list is added, or if the sample chip’s name, number, dates or country appear in the file. The trial build accepts a chip that offers no copy check, so that a U.S. passport reaches the end; “Go to the website” in a trial build leads nowhere, because there is no website behind it.

What to look for, and what each answer settles:

| Look for | It settles |
| --- | --- |
| Did the camera find the lines? How long? | “The camera has never been pointed at a passport” |
| `access.method` | Whether your passport opens with PACE or BAC on this transport |
| `clone_checks` empty or not | **The largest open question below.** The one U.S. passport read so far offered no copy check |
| `passive.chain_ok` | The bundled country certificates cover your passport’s signer |
| `attest` | App Attest works for this bundle id on a real phone |
| The three error screens | The native error classes map to the right sentences |
| Where on the book it read | **Where the cue should point.** The app says the back cover first and the photo page second; see “Where the chip is” below |

**I did not run these commands**, and nothing was installed on a phone from here.

## Ready and not ready, in one table

| Part of the path | State | Verified how | Who closes what is left |
| --- | --- | --- | --- |
| Link from the website opens the app with a session | Not ready | Browser harness and tests only. Universal links need Login.gov’s domain to serve the association file | Login.gov |
| Camera reads the two lines | Not ready | Parser tested; Apple’s text recognition run on drawn pages on a Mac. Never pointed at a passport | Real iPhone and passport |
| Typed fallback | Ready in the harness | Tests, browser. Never typed on a phone | Real iPhone |
| Chip opens: BAC | Ready | ICAO worked example, emulated chip, and one real U.S. passport in the concept build | — |
| Chip opens: PACE | Built, not proven | ICAO worked examples and emulated chip for every mapping. No real PACE document read. The iPhone transport cannot poll PACE-only cards | Real iPhone and a PACE passport; a transport change for PACE-only cards |
| Copy check for a U.S. passport | **Not ready: policy** | See “The copy check and U.S. passports” | Login.gov policy, then server |
| Passive authentication | Ready in tests | Emulated chip with a test country; public specimen data (below); one real read in the concept build | Server draft review by Login.gov |
| Country certificates | Not ready | Two national master lists bundled for the concept; a production source and revocation lists are not settled | Login.gov with the State Department |
| App Attest | Not ready | Tests with chains made for the tests. Never run on a phone; verifier never saw Apple’s real root in use | Real iPhone; Login.gov server |
| Every failure has a screen and a next step | Ready in the harness | Each fault driven in the browser against the emulated chip | Real iPhone to confirm native error classes |
| Server identity, redirects, forwarded link | Ready in tests; server part asked | See “Network”. The claimed, expired, switched-off and update screens were seen on the iPhone simulator at default and largest text. Pinning was not exercised in a build: no pins are set | Login.gov server for the binding; Login.gov names the pins |
| Kill switch and minimum version | Ready in the harness | Tests and browser against the mock | Login.gov server |
| Snapshot and memory handling | Ready in code; compiled, not seen | See “Data handling”. The cover compiled into the simulator build; it was not captured there | Real iPhone |
| Native build | Simulator only | Default and trial builds: BUILD SUCCEEDED, launched against the mock on 2026-12-16. The passport screen and the in-read failure screens need a tap and were not captured natively | Real iPhone |
| Accessibility | Not ready | Roles and labels by query; largest text on simulator for some screens. No VoiceOver pass | Real iPhone; Login.gov accessibility team |
| Languages | English only | Every sentence on the path (welcome, passport, face, last screen, failures, refusals) is in one catalogue; Spanish, French and Chinese not shipped | Login.gov content team |
| Face picture | Not ready | Acted in harness; no vendor, no capture | Login.gov, vendor |
| Passkey | Not ready | Harness and tests; needs Login.gov’s domain | Login.gov; real iPhone |
| Android | Not ready | Kotlin never compiled. Pinning is written as a network security config and tested as text; never through a build | Login.gov engineering |
| Store submission | Not ready | Drafts only; nothing sent | GSA’s Apple and Play account holders |

## The copy check and U.S. passports

This is the first thing to settle, because as built **a U.S. passport would be refused.**

- Passive authentication proves the data was signed by the country. It does not prove the chip is the original: the signed files can be copied to another chip. Doc 9303 part 11 gives two optional answers. Active Authentication: the chip signs a challenge with a key whose public half is in data group 15. Chip Authentication: the chip proves a key whose public half is in data group 14. Both are optional for an issuer ([ICAO Doc 9303 part 11](https://www.icao.int/publications/doc-series/doc-9303), sections 6.1 and 6.2; [BSI TR-03110 part 1](https://www.bsi.bund.de/SharedDocs/Downloads/EN/BSI/Publications/TechGuidelines/TR03110/BSI_TR-03110_Part-1_V2-2.pdf) treats Active Authentication as something a terminal may do “if available”).
- What this repo knows first-hand: the one real read here, a U.S. passport on an iPhone 16 Pro on 2026-12-15 (issue #13), opened with Basic Access Control and **offered no copy check**: no data group 14, no data group 15.
- What public sources say about U.S. passports: no State Department or ICAO page was found that states which of the two, if either, U.S. chips carry, for either the 2007 design or the 2021 Next Generation Passport. Searches on 2026-12-16 returned general descriptions only. An early academic review ([Juels, Molnar and Wagner, 2005](https://eprint.iacr.org/2005/095.pdf)) discusses the first U.S. deployment and the optional status of Active Authentication. So: **one first-hand data point, and no authoritative public statement.** The trial read above adds a second data point; a table by issue year needs more passports than one person has.
- By country: Active Authentication and Chip Authentication are common in EU passports (Chip Authentication is required by the EU’s Extended Access Control profile for fingerprints, TR-03110). No public, current, per-country table was found that this page could cite, so it does not print one.
- What the app and the server drafts do: the app reports every copy check it ran, under exactly three names (`Active Authentication`, `Chip Authentication`, `Chip Authentication mapping`; a test holds the app to them). The server draft (fork PR #2, `b46bf98`) judges Active Authentication itself from the signature and ignores the app’s entry for it, so a key kind the phone cannot check no longer refuses a read; it takes the other two on the attested app’s word, and a failed one always refuses (`clone_check`). The Chip Authentication mapping is in no signed file, so accepting it rests entirely on the attested app. The mock follows the same rules. Put together with the bullet above, a genuine U.S. passport with no check at all is refused at the last step.

The decision is Login.gov’s, and it is a policy one: accept a chip with no copy check as document evidence (with the face comparison carrying the binding to the person), accept it only together with something else, or do not accept such passports. The server draft now decides this from the signed security object, not from the app (fork PR #2, `ead7307`): a chip that lists neither data group 14 nor 15 is refused with its own code, `copy_check_unavailable`, unless Login.gov turns on `passport_chip_without_copy_check_accepted` (default off). The screen says “Can’t use this passport” and “No copy check. Use the site.” The mock plays both settings (`MOCK_WITHOUT_COPY_CHECK=1`), and a chip that does carry a check and reports none passed is still refused. Tested.

Two things stay open after that. Chip Authentication cannot be repeated by a server, so where a chip offers only that, the result rests on the attested app’s word. And an expired document-signer certificate is normal for a passport still in date (signers are used for months, passports last ten years); the server draft refuses it by default behind a flag, which Login.gov will need to turn the right way.

## Chip protocols

| Item | State | Who |
| --- | --- | --- |
| Basic Access Control | Done; ICAO worked example, emulated chip, one real passport | — |
| PACE: generic mapping, integrated mapping, Chip Authentication mapping; ECDH and DH; 3DES and AES | Done in tests (ICAO worked examples in `pace.test.ts`, `pace-variants.test.ts`, emulated chip). Used first when the chip’s EF.CardAccess offers it, with a fall back to BAC unless the key was wrong. Never run against a real PACE chip | Real iPhone and passport |
| PACE-only documents on iPhone | Not done. `react-native-nfc-manager`’s ISO-DEP session does not start Core NFC’s PACE polling; see [native-readers.md](native-readers.md). U.S. passports answer the ordinary poll. Passports issued by states that have dropped BAC (allowed since 2018, per Doc 9303 part 11) may not be found | A second transport in the native module; needs a PACE-only document |
| Chip Authentication | Done in tests against the emulated chip. Never run on a real chip | Real passport that has data group 14 |
| Active Authentication, bound to the server’s nonce | Done in tests (RSA ISO 9796-2 and ECDSA). Never run on a real chip | Real passport that has data group 15 |
| Extended length reads, secure messaging | Done; photo read in ordinary-length chunks on the real read | — |
| Terminal Authentication (fingerprints) | Not done and not wanted: the app never reads data group 3 | — |

## Reading the two lines with the camera

| Failure | What the person sees | State |
| --- | --- | --- |
| Camera permission refused | The typed form, at once | Harness; never on a phone |
| No camera | The typed form | Harness |
| Lines never found (glare, lamination, worn print, low light, angle) | “Type it instead” is available from the first frame. After twenty seconds “Frame both bottom lines.” changes to “Type the details instead.” | The line is new in this PR; the timer has not been watched on a phone |
| A character misread | Check digits reject the frame; three agreeing frames are needed (`steady(3)`). After a wrong key, “Check details” opens the form. It preserves typed entries and keeps the warning until the first edit | Tests cover every single-character corruption |
| Not a passport (ID card, visa page) | Only a 2×44 zone starting with `P` is taken; anything else is ignored and the typed form is offered | Tests |

Open, needs a phone: recognition speed and accuracy on real pages; whether the torch is needed; focus distance on small phones.

## Every chip failure and what the person sees

Each row is one entry in `expo/src/login/failures.ts` with its words in `words.ts`. A test drives each chip fault through the emulated chip and checks which failure it becomes; a local browser build takes `?fault=<name>` on the link to show the screen (`wrong_key`, `moved`, `not_found`, `unreadable`, `busy`, `cancelled`, `no_reader`, `off`, and `once` for a read that fails once and then works). The fault switch does nothing unless the build allows a local server.

| Failure | Title | Line | Button |
| --- | --- | --- | --- |
| Wrong key (misread or mistyped line) | The chip did not open | Check number and dates. | Check details |
| Passport moved, tag lost | The passport moved | Hold still and try again. | Try again |
| Nothing found in time | No passport found | Try the photo page next. (After a try on the photo page: Try the back cover next.) | Try again |
| Chip unsupported, damaged, or needing PACE the phone cannot do | This chip can’t be read | Verify another way online. | Go to the website |
| Phone has no NFC | No chip reader | Verify another way online. | Go to the website |
| NFC off (Android) | NFC is off | Turn on NFC in settings. | Open settings |
| System sheet cancelled | Returns to Found it or the form | No alert | Read the chip |
| Radio busy | The reader is busy | Wait, then try again. | Try again |
| Third failed attempt with a retryable chip fault | Three reads failed | Verify another way online. | Go to the website, with Back to passport under it |
| Passport expired (server) | Passport expired | Verify another way online. | Go to the website |
| Not a U.S. passport (server policy) | Unsupported passport | Verify another way online. | Go to the website |
| Copy check failed (server) | Copy check failed | Verify another way online. | Go to the website |
| Chip has no copy check and the server requires one | Can’t use this passport | No copy check. Use the site. | Go to the website |
| Link expired or claimed during the scan | Link expired / Link on another phone | Get a new link online. | Go to the website |
| Cancelled request, server error or redirect during the scan | Request cancelled / Server error / Redirect blocked | Start over on the website. | Go to the website |
| Too many tries during the scan | Too many tries | Go to the website later. | Go to the website |
| Connection lost or timed out during the scan | Can’t reach Login.gov | Reconnect, then go back. | Back to passport |
| Scanning switched off by the server | Scanning unavailable | Verify on the website. | Go to the website |
| App too old, no store link | Update required | Verify on the website. | Go to the website |
| App too old, accepted store link | Update required | Update the app to verify. | Update |

At arrival link, network and server errors appear above **Sign in** and **Create an account**. A spent link says “Link already used”. The line is “Sign in to start over.” except for connection loss (“Reconnect and sign in.”), too many tries (“Sign in again later.”) and the two app restrictions (“Sign in without scanning.”).

Expired and non-U.S. documents are the server’s decision; the app does not pre-judge them, so a policy change needs no app release. State: all in the harness; the native error classes behind the first five have only been met in the concept build, by hand.

### Where the chip is

Open question. The app’s cue says to rest the phone on the back cover (Sahil, 2026-12-17). We found nothing official that says where the antenna sits in a given book, and descriptions we did find disagree: some put it in the back cover, some in or behind the photo page, and it may differ by the year a book was made. So the app names no country’s design as fact. After “No passport found” the failure line and the cue switch to the other place (back cover, then photo page, then back again), and the system sheet’s own line already names both. The trial read above will say where it read on one real book; that is one book, not a rule.

## Network: the three recorded items

| Item | Was | Now | Cost and what is left |
| --- | --- | --- | --- |
| Redirects on verification calls | `fetch` followed them, and the final address’s origin was checked only afterwards, when the request and its body had already gone | Every hand-off call (`/api/verify/…` and the attestation challenge) is sent with redirects refused. The passport screen says “Redirect blocked”. A test stands up a server that answers `307` to another origin and checks that nothing arrives there. The pages of the cold door still follow redirects, as a browser does; they carry no passport data | React Native’s iPhone networking may follow a redirect whatever the option says. The check after the fact is kept for that case, and it also refuses an answer marked as redirected. **Confirm on a phone**; if it follows, the fix is a small native session delegate. The server should never redirect these routes |
| Server identity | System trust store only | **Choice: constrain the issuer, not the leaf.** The build can pin the public-key hashes of the certificate authorities Login.gov’s host may chain to, through App Transport Security’s `NSPinnedDomains` (`NSPinnedCAIdentities`), written by `plugins/with-login-only.js` from `LOGIN_PINNED_CA_SPKI`. The build refuses fewer than two different pins (one in use, one backup), a non-HTTPS server, or a malformed digest. Pinning the leaf would break at every renewal; pinning the authority survives renewal and fails only when Login.gov changes authority | **No pins are set in this repo**: they are Login.gov’s to name, and guessing them from today’s certificate would be a claim about their operations. Without the variable the system store is used. Operational cost: Login.gov tells the app team before changing authority, a release carrying both old and new pins ships first, and the minimum-version gate retires older builds. The plugin writes Android’s `network_security_config` when pins are set. Never exercised against a live host |
| A forwarded or replayed link | The nonce was held in the cookie of whichever client asked first; a link opened on a second phone worked there too | (1) After a read is accepted the app refuses that link again (“Link already used”). (2) The welcome shows the masked account the server returns (`For j***@example.com`) before anything is read, so a person handed someone else’s link can see it is not theirs. (3) **Asked of the server, played by the mock:** the first client to ask for a nonce claims the session; any other client gets `409` and the app says “Link on another phone”. Tested | (3) is a server change (see login-gov-changes.md). It stops a second device after the first, not a first device that is the wrong one: a link forwarded before its owner opens it still works for whoever opens it first. What stops that person being verified as the account’s owner is the face comparison and the masked account line, not the link |

One timeout, 20 seconds a call. One retry rule: a question (`GET`) is asked up to three times, with pauses of 0.4 and 1.2 seconds, after a dropped connection or a `502`, `503` or `504`. A `503` with `unavailable` stops scanning immediately. Evidence (`POST`) is sent once and never repeated by the app: the nonce is single-use and the chip’s signature is bound to it, so after a failed send the person reads the chip again. Tested.

## App Attest

| Item | State | Who |
| --- | --- | --- |
| Key generation on first use, key id kept in the app’s documents | Written; never run on a phone | Real iPhone |
| An assertion on every changing request, over the nonce, method, path and body hash | Written and tested with a software key | Real iPhone |
| Verifier (`attest/`) | Tested with chains made for its tests only. Never saw a real attestation | Real iPhone, then Login.gov |
| Unsupported device (`DCAppAttestService.isSupported` false: some iPads, extensions, old phones) | The app sends no header; the server refuses with `attestation`. The screen says to verify on the website | Login.gov policy: refuse, or accept at a lower trust |
| Jailbroken device | App Attest is the only signal; the app does not try to detect it itself | Apple’s risk metric (`receipt` refresh) is not used; Login.gov may want it |
| Apple rate limits on `attestKey` | A failure is not retried in a loop; the read goes without a header and is refused once, with the website as the way on | Login.gov: a staged rollout, as Apple’s documentation advises for large installed bases |
| Key lost (restore to a new phone) | The server answers `rejected`; the app forgets the key and enrols again | Tested with the mock |
| Environment | `production` in distributed builds; `development` for the trial build | — |

## Data handling

| Item | State |
| --- | --- |
| Where passport data lives | In memory only. Nothing from the chip, the camera or the typed fields is written to disk, the keychain or preferences. The only file is `login-device.json`: the App Attest key id and, for the cold door, the email |
| How long | Chip buffers are overwritten with zeros right after the post and on every failure path (`forget`). New in this PR: the typed fields and the lines the camera found are cleared when the app has been out of view for more than a minute |
| What cannot be zeroed | JavaScript strings: the typed number and dates, the base64 body of the request, and anything Hermes copied. They are dropped and left to the collector. Stated, not solved; solving it means moving the reader into native code |
| Logs | No `console` call in `src/login`, `src/login/app` or `src/chip` (a test now fails on one). The Swift was not re-read for logging in this pass |
| Analytics, crash reporters | None linked. The privacy manifest declares no tracking |
| Screenshots | iOS cannot block a screenshot. Nothing on these screens shows passport data except the typed fields |
| App-switcher snapshot | New in this PR: a cover in the app’s page colour (light or dark as the phone is) with the wordmark is drawn over every production screen whenever the app is not active (`cover.tsx`), except while the system’s own chip sheet is up, which also makes the app inactive. The rule is tested; the cover has been seen in the browser only. **Whether iOS takes its snapshot after the cover is drawn needs a phone**; if it does not, the fix is a native view added in `applicationWillResignActive` |
| Pasteboard | The app never reads or writes it. A person can still copy from or paste into the three fields with the system menu |
| Keyboard | The fields turn off autocorrect, spell check, autofill and content-type guessing, so the keyboard does not learn the passport number |
| Backups | Android `allowBackup` is false. The iOS documents file holds no passport data |
| Camera frames | Processed in memory by Vision on the phone; no frame is kept or sent. Only the recognised text lines cross into JavaScript |

## Accessibility

| Item | State | Who |
| --- | --- | --- |
| Roles, names, live regions on every production screen | Done; role queries in the browser | — |
| VoiceOver through the chip read | **Never run.** The system NFC sheet is Apple’s and is read by VoiceOver; progress is also announced by the app’s polite live region. Whether the two talk over each other is unknown | Real iPhone |
| Dynamic Type | Screens scale; the passport drawing does not (it is decoration). Largest size looked at on the simulator for the cold-door screens only. The browser harness covered the passport and failure screens at 1.5× text. The largest native size remains untested | Simulator, then a real iPhone |
| Reduce Motion | The welcome and the passport cut between settled poses with no page turning. The percentage still shows progress | Simulator |
| One-handed use | The read needs one hand for the phone and a passport lying on a table; buttons are in the lower half. The camera step needs the page flat; a person who cannot hold the page open can type three things instead | Usability testing with people; nothing here stands in for that |
| Switch Control, Voice Control, Braille | Never tried | Login.gov accessibility team |
| A conformance report | Not written | Login.gov |

## Languages

Login.gov’s website is offered in English, Spanish, French and Chinese (its language picker, and `config/locales` in [identity-idp](https://github.com/GSA-TTS/identity-idp), which is in the public domain). The app is **English only**.

What this PR does: every sentence on the passport screen, every failure and every refusal reason is in one catalogue, `expo/src/login/words.ts`, keyed by name. The app reads the system language at start, picks a table for it if one exists, and sends the language as `Accept-Language` on the hand-off calls so a server that words anything itself can answer in it. A test fails if `passport.tsx`, the welcome, the face step or the last screen holds a sentence of its own.

What it does not do:

- It does not move the cold door’s words: those come from the server’s page descriptions. The labels of the browser harness’s own switches stay in their screens; they are not in a phone build.
- It does not ship Spanish, French or Chinese. **No machine translation was used.** These sentences are new; they are not in Login.gov’s published locale files, so there is nothing published to take them from. Doing it properly needs Login.gov’s content team or its translation vendor to translate the catalogue (172 entries), review them on the screens at the largest text size, and translate the system permission strings (`InfoPlist.strings`) and the sentence on the system’s chip sheet. The mechanism is one more table beside the English one.

## Info.plist, entitlements, privacy manifest, devices

Checked in the generated project (see [build.md](build.md)): `com.apple.developer.nfc.readersession.formats` = `TAG`; ISO 7816 select identifier `A0000002471001` only; `NFCReaderUsageDescription`, `NSCameraUsageDescription` present and specific; no Face ID usage string because the app itself never calls local authentication (passkeys use the system’s own sheet); App Attest environment; associated domains when the domain is set; privacy manifest with no tracking.

| Item | State |
| --- | --- |
| Minimum iOS | 16.4 (the native module’s floor). Passkeys need 16; the wallet button needs newer and is gated at run time |
| Devices | iPhone only (`supportsTablet` false), `nfc` required capability, so the store does not offer it to a phone without NFC. iPhone 7 and later have the reader; iOS 16.4 means iPhone 8 and later |
| `PACE` in the reader-session formats | Not added; needed only with the second transport |
| App Attest capability on the App ID | Needs GSA’s account |
| Privacy manifest required-reason APIs | Four categories from React Native and Expo; re-check at every SDK upgrade |

## Crashes, hangs, offline

| Item | State |
| --- | --- |
| A JavaScript error on a production screen | The root error boundary shows “Something went wrong” with Try again. It was already there; it offers no way to the website, which is a gap |
| A chip that stops answering mid-read | Core NFC ends the session after its own limit (about 20 s without a response, 60 s overall); the app shows “The passport moved”. Android: a 10 s transceive timeout |
| The app killed mid-read | Nothing was saved, so nothing is left. The mock keeps the link for 15 minutes. A fresh read needs a fresh five-minute nonce |
| Offline at arrival | “Can’t reach Login.gov” and “Reconnect and sign in.” The read needs a nonce before it starts |
| Offline after the read | “Can’t reach Login.gov” with Back to passport. The buffers are zeroed and the person reads the chip again, because the chip’s signature was bound to a nonce that is now spent |
| Slow network | 20 s per call. After GET retries or one failed send, the app shows the connection error |
| Crash reports | None collected. Apple’s own opt-in crash reports reach the developer account through Xcode; they contain no app data |

## Face picture and passkey, as they bear on this path

Both are optional steps after the read and both are behind flags. The face step has no vendor and has never captured a face; a chip read without it is document evidence only (README, “Tying the person to the passport”). The passkey step needs Login.gov’s domain and has never run on a phone. Neither blocks a first release of the chip read alone if Login.gov’s policy accepts the chip read as one piece of evidence; whether it does is row 2 of the launch checklist.

## Android

The shared reader, screens and transport are the same code. Pinning has an Android half: with `LOGIN_PINNED_CA_SPKI` set, `plugins/with-login-only.js` writes `res/xml/network_security_config.xml` with a `pin-set` for the one host (the same digests, the same refusal of fewer than two, cleartext off) and points the manifest at it. It is tested as text only and has never been through `expo prebuild -p android` or a build. The pin set carries no expiry date, so a build fails closed if Login.gov changes authority without a release. The Kotlin half of the native module (key attestation, passkeys) has never been compiled; the camera view has no Android implementation, so Android types the three things. NFC-off detection and the settings button exist for Android only. Needs: an Android SDK, a phone, and everything in [android.md](android.md).

## Store submission

Drafts in [store/](store/README.md); nothing sent. Needs GSA’s accounts: App ID with NFC Tag Reading, App Attest and Associated Domains; a staging server and a review account, because a reviewer has no passport flow they can complete without one (review notes must explain the NFC step and include a video); export compliance answers (the app carries its own 3DES/AES/ECDH); privacy answers; age rating; the Play equivalents.

## Operations

| Item | State | Who |
| --- | --- | --- |
| Kill switch | New in this PR. The server answers `503` `{ "error": "unavailable" }` on `GET` and `POST`; the app shows “Scanning unavailable”. It offers sign-in at arrival and the website during the scan. Played by the mock, tested | Login.gov server |
| Minimum version | New in this PR. The app sends `X-Login-App-Version`; the server answers `426` with `minimum_version` and an optional `store_url`, or carries `app.minimum_version` on a `GET`, which the app compares itself; the app shows “Update required”. It offers sign-in at arrival. During the scan it offers Update for an accepted store address and the website otherwise. Played by the mock, tested | Login.gov server |
| Incident handling | Not written. Needs: who can flip the switch, how certificate-authority changes are announced, how a bad build is pulled | Login.gov |
| Telemetry with no personal data | None in the app. Everything Login.gov needs to run this (reads started, refused by reason, attestation results, app version) is visible to the server from the requests themselves. What the server cannot see (how the lines were found, how many tries, which failures on the phone) is not sent anywhere. The trial build’s result file shows what such a record could hold without personal data, if Login.gov wants one | Login.gov |
| Country certificate updates | The list is bundled at build time; a new signer certificate from State needs no update (signers chain to the country certificate), a new country certificate does. The server’s list is what counts; the phone’s copy only shapes what the phone reports | Login.gov with the State Department |

## Tested against public specimen data

Sources and terms are in the source ledger, [“Passport chip test data”](../../.github/pr/verify/SOURCES.md#passport-chip-test-data). No real person’s passport data is in this repo or was used.

- Used: the standard’s worked examples for Basic Access Control and PACE (already in the repo), and, new in this PR, the standard’s specimen data groups from Doc 9303 part 10 (a first data group and a data group 11 for invented holders). The parser reads them as the standard prints them, and the evidence check refuses the specimen first data group under another chip’s security object and sees that it expired in 2012.
- **Not found: a public specimen chip with its own security object and test country certificate.** The signature and chain checks therefore still rest on the chip this repo generates and on the real master lists. The two open-source readers looked at carry a security object or signer certificates from real documents in their tests; those were deliberately not used.

## Top gaps, in order of risk to a real person

1. A genuine U.S. passport is refused unless Login.gov turns a setting on: the one read so far offered no copy check. The refusal now has its own code and screen. Policy for Login.gov.
2. The production screens, the camera and App Attest have never run on a phone. One read by the user closes most of it.
3. A forwarded link: the server-side binding is asked for, not built upstream.
4. No production source for country certificates and revocation lists.
5. No pins are set, because they are Login.gov’s to name; the pinning itself has never been exercised in a build on either platform.
6. No face comparison exists, so nothing ties the person to the passport.
7. VoiceOver has never been run through the read.
8. English only.
9. PACE-only passports cannot be found by the iPhone transport.
10. Android is uncompiled, and nothing has been through store review.
