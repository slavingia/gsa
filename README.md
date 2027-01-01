# America

One app. **America** checks who you are, starting with an ID in your phone’s wallet or a passport, and signs you in to the IRS or any other government app with Face ID. That sign-in is called **Login with America**. The same app is where agencies reach you: messages, alerts, benefits, forms and records. Stand-ins for the IRS’s app, the VA’s app and Utah’s unemployment page give it someone to talk to.

The prototype is a phone with all of them on it. Each is its own Expo app, they run at the same time, and they pass links to each other. See [Four apps](#four-apps).

This is a personal concept by Sahil Lavingia. It is not an official Login.gov, IRS, VA, State of Utah or GSA product, website or plan. All personal details, records and codes are samples. The codes in **Verify someone**, **Your proofs** and the sealed facts can be scanned. The rest cannot.

- [Read the write-up](https://slavingia.github.io/gsa/), in three phases: [Login with America](https://slavingia.github.io/gsa/#phase-1), the build I’d ship first, then [Verify with America](https://slavingia.github.io/gsa/#phase-2), then [Fly with America and the rest](https://slavingia.github.io/gsa/#phase-3)
- [Open the prototype](https://slavingia.github.io/gsa/prototype/)
- [Watch the twelve-second film](https://slavingia.github.io/gsa/announce/)
- [Watch the second film, “Ask anything”](https://slavingia.github.io/gsa/announce/ask/)
- [Watch the third film, “With America”](https://slavingia.github.io/gsa/announce/with/), thirty seconds in the same order, with all five sample people

Open Jordan’s [sample PDF](assets/samples/ssa-earnings-and-family-dec-2-2026-sample.pdf) or [earnings CSV](assets/samples/ssa-earnings-dec-2-2026-sample.csv). Both files came from the prototype.

## Coverage: how many Americans can prove who they are digitally

The goal is 100%: every person in the United States able to prove who they are from a phone, or with help when a phone is not the answer. This tracks how close each path gets. Every share is of the 341,784,857 people in the 50 states and DC (Census Vintage 2025). "Could use it" is an upper bound: it counts where people live or what they could hold, not who has the ID, the phone or the habit. Numbers were checked on December 30, 2026 unless the row says otherwise. [See the sources](.github/pr/verify/SOURCES.md#coverage-how-many-americans-can-prove-who-they-are-digitally).

| Path | In this prototype | Could use it today | Do use it |
| --- | --- | ---: | --- |
| Mobile license or state ID, any program | Built: the mobile ID checker, with sample issuers | 47.7% (24 states, checked December 13) | Not published |
| … in Apple Wallet | Built, with sample issuers | 35.6% (16 states) | Not published |
| … in Google Wallet | Built, with sample issuers | 27.2% (11 states) | Not published |
| … in Samsung Wallet | Not built on its own | 11.7% (8 states) | Not published |
| … in a state’s own app | Not built on its own | 29.1% (12 states) | Not published |
| Passport chip, read on an iPhone | Built: one real U.S. passport read on 2026-12-15 | 21.6% | One read, this project’s own |
| Passport chip, read on an Android phone | Built, pending: checked only through a stand-in for the radio | 16.5% | None |
| Google Wallet ID pass, made from a U.S. passport | Proposal: the production profile asks through Credential Manager and the identity-idp draft reads both of its document types; no real answer yet | 16.5% | Not published |
| Apple Wallet Digital ID, made from a U.S. passport | Proposal: the production profile opens Apple’s answer, checked only against Apple’s sample | 21.6% | Not published |
| Samsung ID with CLEAR, made from a U.S. passport | Not built | Within the 16.5% | Not published |
| A check another agency already ran (the Trump Account start) | Acted, with a test key | 0%: no agency exchange exists | None |
| Utah’s State-Endorsed Digital Identity | Acted | 0%: Utah had issued none as of October 2026 | None |
| ITIN and an agency review, no Social Security number | Acted, proposal | Not counted | None |
| **Any digital path, de-duplicated** | | **about 56%** | **Not known** |

The passport rows multiply three shares: valid U.S. passports per resident (143,116,633 in fiscal year 2024, so 41.9%), adults with a smartphone (91%, Pew, 2026), and each platform’s share of mobile web traffic (iOS 56.7%, Android 43.3%, StatCounter, November 2026). Android assumes every Android phone has NFC; no count was found. The mobile ID rows are the people who live in the states TSA lists for that wallet, whether or not they hold a license. The wallet rows say who could hold the ID; Login.gov accepts some state mobile IDs in Google Wallet and Samsung Wallet, and no passport-derived wallet ID online.

The "any digital path" figure is an estimate. It takes the smartphone share once (91%), and inside it the union of two groups treated as independent: people in a mobile ID state who hold a license (47.7% of residents times 69.5%, the 237,655,885 licensed drivers of 2023 per resident) and people with a passport (41.9%). That gives 0.91 × (1 − (1 − 0.332) × (1 − 0.419)) ≈ 56%. It undercounts holders of a non-driver ID and overcounts children, people abroad and passport cards, which have no chip a phone can read. The wallet-only paths add no one new: each needs a license from a listed state or a passport.

### What is left to reach 100%

- **No license or ID from a mobile ID state, and no passport.** About half of residents live outside the 24 states (52.3%), and 58% hold no valid passport. Closing it: more states issuing mobile IDs, and Login.gov’s Post Office check, which today needs a physical state ID or license and does not take a passport.
- **No smartphone, or one without NFC.** 9% of adults have no smartphone. Closing it: in-person and assisted checks, and a computer that hands the step to someone else’s phone (proposal).
- **Children.** 21.1% of residents are under 18. A passport for a child under 16 lasts five years. Closing it: a parent or guardian acting for them, as [`delegate/`](docs/delegation/README.md) proposes.
- **States with no mobile ID.** Next milestones: [North Carolina](https://www.ncdot.gov/dmv/license-id/nc-mobile-id/Pages/nc-mobile-id.aspx) plans mobile ID for spring 2027. [Utah](https://dld.utah.gov/utah-mdl/) ends its mobile driver license on January 1, 2027, and TSA stops taking West Virginia’s on May 4, 2027, so the count can go down as well as up.
- **Passports without a chip.** Every U.S. passport book issued since August 2007 has a chip, and an adult book lasts ten years, so no unchipped book is still valid. Passport cards carry no chip a phone can read (1,741,527 were issued in fiscal year 2024).
- **Android passport reads.** The reader runs on Android, but only against a stand-in for the radio. A first real read is the next milestone. Pending in [`android-native-links`](https://github.com/slavingia/gsa/tree/android-native-links).
- **Wallet IDs made from a passport.** Apple, Google and Samsung each offer one, accepted at TSA. None is accepted online by Login.gov yet. Closing it: Login.gov registering with each wallet and trusting each issuer’s certificate.
- **People who cannot use a phone at all.** In person at a Post Office, or with help from someone they choose. These stay, whatever the phone share becomes.

## A poster that says what to bring

Open [the office’s poster link](https://slavingia.github.io/gsa/prototype/?start=need).

1. The office prints one small QR code per program. It is a plain link, 66 characters at most, that names the program and the facts it checks. It holds nothing about anyone.
2. If every fact comes from one agency with its own app, that app makes the proof. If they span agencies, America keeps a checklist.
3. For each agency America opens that agency’s own app. The person approves once there, the app returns signed facts, and America verifies them and moves on.
4. For someone without an agency’s app, asking through Login with America stays on every row.
5. Ready leads to the same one code or link, checked by the same web page.

The agency apps are stand-ins drawn in a browser. The link, the request and return an agency’s app must implement, and test vectors are in [expo/VERIFY.md](expo/VERIFY.md#for-an-agency-app). The link is not signed, and the notes say why.

## Your proofs

Open [Rosa Delgado’s phone](https://slavingia.github.io/gsa/prototype/?start=ready) and [a caseworker’s web page](https://slavingia.github.io/gsa/prototype/?start=desk) in two tabs of the same browser.

1. Under **Your proofs**, Rosa adds proof of income from the IRS, then her Social Security benefits. Each is one approval with Face ID. Nothing is typed.
2. The app lists the programs her facts appear to meet: Lifeline, SNAP’s gross income test, a USCIS fee waiver, two parks passes. “Looks met” covers only what can be checked. The office decides.
3. She opens one and taps **Show code with Face ID**. The caseworker’s page scans it and shows the answers with the agency behind each, and no name, amount or record.
4. **Link** sends the same proof in the part of a link after the `#`, which no server receives.

Each fact is signed once and can be shown any number of times: every showing is a fresh zero-knowledge proof, so two showings cannot be linked to each other or to the agency’s signature. A fact that can change carries the day the agency attested it, hidden, and the proof says only that it is valid now. This uses BBS signatures on BLS12-381, which is not a FIPS-approved curve, and it roughly doubles the size of the codes. It is unaudited demonstration cryptography. The 23 facts, the proofs behind them, the sizes and what is not solved are in [expo/VERIFY.md](expo/VERIFY.md). The program rules and what is assumed are in [the source ledger](.github/pr/verify/SOURCES.md#programs-checked-from-collected-proofs). None of the facts was checked against an agency’s own documentation, and no agency or program office has agreed to any of this.

## Verify someone

The same facts can be asked for. Casey Morgan taps **Verify someone** above the Ask line (it is also under Forms), taps a common check or adds up to four questions from five agencies, and shows a request code. The other person taps the code button at the top right of Wallet, or the small one beside the Ask line on Home, lets the app use the camera, reviews each answer beside the agency it comes from, and approves with Face ID. “No” starts switched off. A fact with no record reads “Can’t answer”, and the asker sees it as “Not shared”.

| Check | Casey | Answerer |
| --- | --- | --- |
| A senior discount: 65 or older, from Login.gov | [`ask-senior`](https://slavingia.github.io/gsa/prototype/?start=ask-senior) | [`rosa-verified`](https://slavingia.github.io/gsa/prototype/?start=rosa-verified) |
| A property tax exemption: veteran, rated 10% or more, from VA | [`ask-property`](https://slavingia.github.io/gsa/prototype/?start=ask-property) | [`answer`](https://slavingia.github.io/gsa/prototype/?start=answer) |
| The Lifeline phone discount: receives SSI, from SSA | [`ask-phone`](https://slavingia.github.io/gsa/prototype/?start=ask-phone) | [`rosa-verified`](https://slavingia.github.io/gsa/prototype/?start=rosa-verified) |
| Utah property tax relief: 2025 adjusted gross income under $44,221, veteran, rated 10% or more | [`ask`](https://slavingia.github.io/gsa/prototype/?start=ask) | [`answer`](https://slavingia.github.io/gsa/prototype/?start=answer), or [`answer-no`](https://slavingia.github.io/gsa/prototype/?start=answer-no) right at the limit |

Open one pair at a time in two tabs of the same browser. The browser acts Face ID and passes the QR image between tabs in place of a camera, and every such control is labelled **Browser harness**. The proofs are real and unaudited. This flow hasn’t run on a device. To try it locally, run `python3 -m http.server 8000 --bind 127.0.0.1 --directory prototype` here and open `http://127.0.0.1:8000/?start=ready`.

With Playwright, Chromium, Pillow and FFmpeg installed, `python3 expo/scripts/walkthrough.py` takes stills of each screen at two heights and records `.result/facts-walkthrough.mp4`.

## What is here

- `index.html` and `assets/` are the write-up. The [Public Sans license](assets/fonts/LICENSE.txt) and [Source Sans 3 license](expo/assets/fonts/OFL.txt) are included.
- `expo/america/` is America. `expo/irs/`, `expo/va/` and `expo/utah/` are stand-ins for the IRS’s app, the VA’s app and Utah’s unemployment page. `expo/src/` is what they share, and `expo/phone/` is the page that runs them on one phone.
- `prototype/` is their web build, committed so GitHub Pages can serve it.
- `notify/` is a notification service agencies could share, with [its design](docs/notifications/README.md) and [an example sender](examples/agency-sender/). `node notify/server.mjs` runs it with the prototype connected.
- `delegate/` is one service for letting someone act for you at any agency, with each agency’s own form as a template: [its design](docs/delegation/README.md), [a representative’s side](examples/representative/), [an agency’s desk](examples/agency-record/) and [the agency’s own app with a banner on top](examples/agency-site/). [It runs in a browser with nothing behind it](https://slavingia.github.io/gsa/delegate/), and `node delegate/server.mjs` runs the same pages against a service.
- `docs/production/` and `expo/src/login/` are Login as it might ship, built from the same code: a plain app that signs in against a real identity-idp server, keeps a sign-in key on the phone and reads a passport chip. Everything else is flagged off in it. `attest/` checks the app attestation it sends. Start at [`docs/production/README.md`](docs/production/README.md). It has not run on a phone.
- `docs/idp-api/`, `idp-mock/` and `examples/agency-ui/` are a sketch of the app as the identity provider's own front end: a design, an API contract, a mock of it, and a stand-in for a national park's permit pages around it.
- `docs/computer-sign-in/` is the design for approving a sign-in on a computer from the phone. `expo/phone/computer.js` and `service.js` play the computer and Login.gov’s side of it in the prototype.
- `examples/backup-claim/` is a small form that keeps taking unemployment claims while a state's main system is down, behind that same gateway, with [its design](docs/continuity/README.md). `node examples/backup-claim/demo.mjs` runs an outage drill on one computer.
- `states/` is a one-page proposal for states about those two: [what a state would get, and what it wouldn’t](https://slavingia.github.io/gsa/states/). It is speculative, and no state has agreed to it.
- `schema/` is [a schema for government forms](https://slavingia.github.io/gsa/schema/), as TypeScript and JSON, with 33 real forms written in it and [a list of the most-filed forms](docs/hosted-forms/coverage.md) and which ones fit. It is a personal concept, and no agency has reviewed or adopted it.
- `docs/hosted-forms/fact-graph.md` is about tax returns, which are off as a form. One flag, `taxReturns`, shows one that is worked out by the IRS’s own rules and never filed. The IRS hasn’t reviewed it.
- `docs/hosted-forms/` is the design for a state’s own form inside America, with answers only the state can open. The weekly unemployment claim in the prototype is the first.
- `gateway/` puts Login.gov sign-in in front of a website without changing the website, with [its design](docs/gateway/README.md) and [an invented city's site](examples/town-site/) behind it. `node gateway/demo.mjs` runs all of it on one computer.

## Running the prototype

### Four apps

```
cd expo
npm install
npm run export:web                                        # builds all four into prototype/
python3 -m http.server 8000 --directory ../prototype      # the phone, at http://127.0.0.1:8000/
```

`npm run export:web america` rebuilds one app. To work on one by itself, run `npm run start:america`, `start:irs`, `start:va` or `start:utah`.

| App | What it does | Folder |
| --- | --- | --- |
| America | Checks an ID, signs you in to other apps, holds your IDs and shows them to a person. Also messages, benefits, forms and requests, records, family and proofs | `expo/america/` |
| IRS | A stand-in that signs in with Login with America, answers America and sends to it | `expo/irs/` |
| VA | A stand-in that signs in with Login with America, shows a rating and answers America | `expo/va/` |
| Utah DWS | A stand-in for Utah’s Workforce Services: an unemployment claim, and a Medicaid application | `expo/utah/` |

#### An unemployment claim, then the VA and the IRS

[`?start=claim`](https://slavingia.github.io/gsa/prototype/?start=claim) is one story across all four. Utah pays no new or reopened claim until the person’s identity is verified at Login.gov, [even if they already have an account there](https://jobs.utah.gov/ui/FAQ.html). Here Jordan already holds a Utah digital identity. Face ID shows it to the claim, and Utah’s page checks Utah’s own signature. It gets a name and that proof, and no photo, selfie or Social Security number. [`?start=claim-first`](https://slavingia.github.io/gsa/prototype/?start=claim-first) is the same claim for someone new to America.

Then America is asked what can help between jobs. Utah property tax relief is [a real program that counties run](https://files.tax.utah.gov/tax/forms/pubs/pub-36.pdf), and it wants three things here: a Utah identity, a VA rating of 10% or more, and 2025 income under $44,221. The county also checks who owns and lives in the home and counts everyone’s income there, which this does not show. America opens the VA’s app and the IRS’s app, each asks before it answers, and one code proves all three about one person. The county sees three yeses, and neither the rating nor the income. The proofs are real and checked in the page. The cryptography is unaudited demonstration code, everything else is acted, and it has run only in a browser. Nobody at Utah, the VA or the IRS has reviewed or agreed to any of it. It is behind the `betweenJobs` flag.

#### A Medicaid application with a passport

[`?start=medicaid`](https://slavingia.github.io/gsa/prototype/?start=medicaid) is an application from someone with a foreign passport and no Social Security number. America reads the passport’s chip, matches a face, and asks before it shares a name, a birth date and the passport number. Utah asks USCIS about status and decides. America never holds a status. It does not change who qualifies. The chip in the browser is a sample, the USCIS check is acted, and nobody at Utah, USCIS or GSA has agreed to it. It is behind the `medicaidPassport` flag.

America has four tabs: Home, Wallet, Benefits and Inbox. Home is a greeting, the one thing that needs you, your chats and a line to ask anything. Answers come from a short list on the phone (`expo/src/ask/answers.ts`), and no model is behind it, unless the `askUsai` flag is on and a proxy is set: then a question the list cannot answer is sent alone to USAi, GSA’s AI platform, and its reply is shown labelled ([`docs/usai/`](docs/usai/README.md); off by default and never run against USAi). One answer is not America’s to give: asked where a refund is, it says it cannot see into an IRS account and offers to ask the IRS. The phone switches to the IRS stand-in, which names what America would get and asks you to allow it with Face ID, and the answer comes back to the chat. A no shares nothing. It is the shape of an OAuth consent between two apps on one phone, acted in a browser, and the IRS has not been asked about it. Forms and Records have no tab and open from an answer. Activity, notifications and settings are behind the person button on Home. Home’s sky follows the sun, worked out from the phone’s clock and time zone alone, and the app is dark from sunset to sunrise. Behind flags, a few faint things cross that sky once the sun is down. At dusk a rocket goes up far away, a small light with a trail that fades ([`?start=sky&hour=dusk`](https://slavingia.github.io/gsa/prototype/?start=sky&hour=dusk)). After dark a line of satellites climbs across now and then, and once in a while a shooting star falls ([`?start=sky&hour=22`](https://slavingia.github.io/gsa/prototype/?start=sky&hour=22)). Nothing in that sky carries a name or a mark. Pages that stand in for someone else’s (an agency’s app, Utah’s website, an office’s desk) keep their own daylight at night, as the IRS stand-in does. `?hour=22` in the address shows any hour.

They are separate projects in one npm workspace, with their own name, icon, bundle identifier and routes. Nothing is held in common while they run. In the browser each runs in its own frame, and the phone page passes a link from one to another the way iOS would, with the way back in the corner. Which app may ask for what is in each app’s `links.ts`. On a phone those links would be universal links between installed apps; that part has never been built or run on a device.

### On a phone or simulator

`npm run start:america` (or `start:irs`) serves one app. Press `w` for the browser. On a phone or a simulator it needs a native build (`npx expo run:ios` or `run:android`, in that app’s folder), because the NFC library is not in Expo Go. Before it was split into separate apps, the app was run in a browser, in an iOS simulator, on an iPhone, and on an Android 16 emulator (a Pixel 8 image with Google Play; it builds with JDK 17 and Android SDK 36). An emulator has no NFC, and its Bluetooth has no other phone to reach, so there the chip reader and the in-person reader use their sample chips and sample phone (see [Android on an emulator](#android-on-an-emulator)). America and the IRS stand-in, as they are now, have also been built and run on the Android 16 emulator: the IRS stand-in's Login with America opens America, which verifies with the Utah ID in the phone's wallet and sends Jordan back signed in. Set `EXPO_PUBLIC_START_AT` to a route such as `/chip?read=sample` when building, and the app opens on that screen. The person button at the top of Home opens Profile, with Activity, the people, sound, haptics and the readers.

### Android on an emulator

On a Mac with Apple silicon, without Android Studio:

```
brew install openjdk@17 android-commandlinetools
export JAVA_HOME=/opt/homebrew/opt/openjdk@17/libexec/openjdk.jdk/Contents/Home
export ANDROID_HOME=~/Library/Android/sdk
sdkmanager --sdk_root=$ANDROID_HOME "cmdline-tools;latest" "platform-tools" "emulator" "platforms;android-36" "build-tools;36.0.0" "system-images;android-36;google_apis_playstore;arm64-v8a"
export PATH=$ANDROID_HOME/cmdline-tools/latest/bin:$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$PATH
avdmanager create avd -n gsa36 -k "system-images;android-36;google_apis_playstore;arm64-v8a" -d pixel_8
emulator -avd gsa36 &
cd expo/america && npx expo run:android
```

- If a network filter on the Mac inspects HTTPS, Gradle fails with `PKIX path building failed`. Give Java a trust store that also holds the filter's root certificate, through `JAVA_TOOL_OPTIONS="-Djavax.net.ssl.trustStore=… -Djavax.net.ssl.trustStorePassword=…"`, rather than changing the JDK's own.
- Sign-in asks for a strong biometric. Set a screen lock with `adb shell locksettings set-pin 1234`, add a fingerprint in Settings, and touch the sensor with `adb emu finger touch 1`.
- The emulator's Chrome is too old for the Digital Credentials API until it is updated from the Play Store, which takes a Google account.

### Choose a person

Opened plain, the prototype shows the phone’s home screen: four apps and seven things to try. To choose a sample person and where they start, press the person button at the top of Home, then **Choose a person**, or hold the screen an app opens with. Each choice starts every app fresh and opens the right one. A link can open one directly with `?start=` and its id, on the directory ending in `/prototype/`. Refreshing an inner route on a static host may give a 404.

| Person | Start | `?start=` | Lands on |
| --- | --- | --- | --- |
| Jordan Rivera | Unemployment claim | [`claim`](https://slavingia.github.io/gsa/prototype/?start=claim) | Utah’s My Unemployment, with a claim waiting on an identity check |
| Jordan Rivera | Unemployment claim, new to America | [`claim-first`](https://slavingia.github.io/gsa/prototype/?start=claim-first) | The same page, not verified, with a Utah digital identity in the phone’s wallet |
| Ana Lima | Medicaid application, passport only | [`medicaid`](https://slavingia.github.io/gsa/prototype/?start=medicaid) | Utah’s Medicaid application, not verified, with a Brazilian passport and no Social Security number |
| Jordan Rivera | First IRS sign-in | [`first`](https://slavingia.github.io/gsa/prototype/?start=first) (the default; `utah` still works) | IRS sign-in, not verified, with a Utah digital identity in the phone’s wallet |
| Jordan Rivera | Trump Account claimed | [`trump`](https://slavingia.github.io/gsa/prototype/?start=trump) | A stand-in for Treasury’s Trump Accounts app, not verified, with Mia’s account already claimed there. It sits in America. **Add to Login.gov** opens Login, which verifies Jordan on the ID check that app already ran. |
| Jordan Rivera | Already verified | [`verified`](https://slavingia.github.io/gsa/prototype/?start=verified) | Login: Your IDs |
| Jordan Rivera | First time in America | [`america`](https://slavingia.github.io/gsa/prototype/?start=america) | America’s welcome, not verified yet. It says **ID found in your wallet**, with **Verify with this ID** and a button for each other way to verify. |
| Jordan Rivera | Already signed in | [`home`](https://slavingia.github.io/gsa/prototype/?start=home) | America: Home |
| Jordan Rivera | America in a serif | [`serif`](https://slavingia.github.io/gsa/prototype/?start=serif) | America: Home, with titles and figures in a serif like America.gov’s. Everywhere else America prints in the phone’s own font. |
| Jordan Rivera | The sky over Home | [`sky`](https://slavingia.github.io/gsa/prototype/?start=sky&hour=22) | America: Home. After dark a faint line of satellites climbs across its sky now and then, the first a few seconds in, and once in a while a shooting star falls. At dusk a rocket goes up far away instead ([`&hour=dusk`](https://slavingia.github.io/gsa/prototype/?start=sky&hour=dusk)). By day the sky is only its colours, so the link asks for ten at night. |
| Jordan Rivera | Forms, already filled in | [`forms`](https://slavingia.github.io/gsa/prototype/?start=forms) | America: Forms |
| Jordan Rivera | Answer a volunteer | [`answer`](https://slavingia.github.io/gsa/prototype/?start=answer) | Scan Casey’s request |
| Jordan Rivera | One answer is No | [`answer-no`](https://slavingia.github.io/gsa/prototype/?start=answer-no) | The same grant, with income right at the limit |
| Jordan Rivera | Medicaid review due | [`renewal`](https://slavingia.github.io/gsa/prototype/?start=renewal) | America, with a notification from Utah |
| Jordan Rivera | Review where records disagree | [`mismatch`](https://slavingia.github.io/gsa/prototype/?start=mismatch) | The same, where wage records list a second employer |
| Jordan Rivera | At the tow yard | [`tow`](https://slavingia.github.io/gsa/prototype/?start=tow) | The yard’s request |
| Jordan Rivera | Income proof for a scholarship | [`income`](https://slavingia.github.io/gsa/prototype/?start=income) | A question from Ogden’s Marshall White Center. The [local demonstration and message format](expo/INCOME.md) cover the signed round trip. |
| Jordan Rivera | Sealed income over the limit | [`sealed-over`](https://slavingia.github.io/gsa/prototype/?start=sealed-over) | The same offer for an income over the limit. The proof says no. |
| Jordan Rivera | A tax return to confirm | [`return`](https://slavingia.github.io/gsa/prototype/?start=return) | America, with an alert that a return was filed in Jordan’s name. This one is Jordan’s. |
| Jordan Rivera | A tax return you didn’t file | [`return-stolen`](https://slavingia.github.io/gsa/prototype/?start=return-stolen) | The same alert, for a return somebody else sent |
| Jordan Rivera | Records to see and share | [`records`](https://slavingia.github.io/gsa/prototype/?start=records) | Records |
| Jordan Rivera | Messages from three agencies | [`notices`](https://slavingia.github.io/gsa/prototype/?start=notices) | The inbox, with a notice from the IRS arriving. [The design and the service behind it](docs/notifications/README.md). |
| Jordan Rivera | Benefits after a life event | [`benefits`](https://slavingia.github.io/gsa/prototype/?start=benefits) | Find benefits: a life event, questions asked once, and one list across agencies, using the rules USA.gov’s benefit finder published. [Sources](.github/pr/verify/SOURCES.md#finding-benefits-by-life-event). |
| Jordan Rivera | Sign in against the API | [`api`](https://slavingia.github.io/gsa/prototype/?start=api) | Typed sign-in screens. They need the mock API running on your computer, and say so when it is not. See [the sign-in API](#the-sign-in-api). |
| Jordan Rivera | Sign in on a computer | [`computer`](https://slavingia.github.io/gsa/prototype/?start=computer) | A computer beside the phone, at IRS.gov’s sign-in page. The phone asks, checks a face and reads a code off the computer’s screen. See [a sign-in on a computer](#a-sign-in-on-a-computer). |
| Jordan Rivera | Add a PIV card | [`piv`](https://slavingia.github.io/gsa/prototype/?start=piv) | The card is read and checked, the PIN is optional, and a Federal employee card lands in the wallet. [What is real, the standards and the open questions](docs/piv/README.md). |
| Jordan Rivera | A PIV card that needs a reader | [`piv-reader`](https://slavingia.github.io/gsa/prototype/?start=piv-reader) | The same, with a card that takes no PIN over the air |
| Jordan Rivera | A PIV card the agency revoked | [`piv-revoked`](https://slavingia.github.io/gsa/prototype/?start=piv-revoked) | The wallet card, withdrawn. A checker is told no. |
| Casey Morgan | Passport first | [`casey`](https://slavingia.github.io/gsa/prototype/?start=casey) | IRS sign-in, not verified. Login.gov offers a passport book in Casey’s current name. |
| Casey Morgan | Name change and a military ID | [`casey-verified`](https://slavingia.github.io/gsa/prototype/?start=casey-verified) | Login: Your IDs |
| Casey Morgan | Signed in, on active duty | [`casey-home`](https://slavingia.github.io/gsa/prototype/?start=casey-home) | America: Home |
| Casey Morgan | Add a Common Access Card | [`cac`](https://slavingia.github.io/gsa/prototype/?start=cac) | The CAC is read and checked, then lands in the wallet |
| Casey Morgan | Verify someone | [`ask`](https://slavingia.github.io/gsa/prototype/?start=ask) | Signed in as the volunteer |
| Casey Morgan | Check a senior discount | [`ask-senior`](https://slavingia.github.io/gsa/prototype/?start=ask-senior) | Verify someone, with one question chosen |
| Casey Morgan | Check a veteran’s rating | [`ask-property`](https://slavingia.github.io/gsa/prototype/?start=ask-property) | Verify someone, with two questions for VA |
| Casey Morgan | Check for a phone discount | [`ask-phone`](https://slavingia.github.io/gsa/prototype/?start=ask-phone) | Verify someone, with one question for SSA |
| Casey Morgan | A caseworker’s web page | [`desk`](https://slavingia.github.io/gsa/prototype/?start=desk) | A web page that checks a prepared proof |
| Rosa Delgado | Getting ready for a benefits appointment | [`ready`](https://slavingia.github.io/gsa/prototype/?start=ready) | Your proofs, with only Login.gov’s facts held |
| Rosa Delgado | Scanned an office’s poster | [`need`](https://slavingia.github.io/gsa/prototype/?start=need) | What to bring, with the IRS and SSA stand-in apps installed |
| Jordan Rivera | Scanned a poster, and the answer is no | [`need-jordan`](https://slavingia.github.io/gsa/prototype/?start=need-jordan) | What to bring; the checked facts don’t meet it |
| Casey Morgan | Scanned a poster, and an agency has no record | [`need-casey`](https://slavingia.github.io/gsa/prototype/?start=need-casey) | What to bring |
| Rosa Delgado | Proofs already collected | [`rosa-verified`](https://slavingia.github.io/gsa/prototype/?start=rosa-verified) | America: Home |
| Jordan Rivera | A VA rating, sealed | [`sealed-va`](https://slavingia.github.io/gsa/prototype/?start=sealed-va) | A page in the VA’s style offers to seal a 40% rating. The wallet proves the 10% or more that Utah’s veteran property tax exemption asks for, without showing the rating. |
| Jordan Rivera | Medicare Part B, sealed | [`sealed-medicare`](https://slavingia.github.io/gsa/prototype/?start=sealed-medicare) | Proves Part B enrollment for a Medigap application without the Medicare number. |
| Jordan Rivera | Utah Medicaid, sealed | [`sealed-utah`](https://slavingia.github.io/gsa/prototype/?start=sealed-utah) | Proves Medicaid coverage for the Lifeline phone discount without the case. |
| Casey Morgan | Social Security earnings, sealed | [`sealed-ssa`](https://slavingia.github.io/gsa/prototype/?start=sealed-ssa) | Proves 2025 earnings within a HOME apartment’s income limit without the amount. |
| Jordan Rivera | Sealed income for a scholarship | [`sealed`](https://slavingia.github.io/gsa/prototype/?start=sealed) | The IRS app’s offer to seal an income amount. The wallet then proves a limit without showing the amount. [The design, the format and its limits](expo/SEALED.md). |
| Casey Morgan | At the front desk | [`checker`](https://slavingia.github.io/gsa/prototype/?start=checker) | The checker’s page. It needs the mock Login.gov service running on your computer, and says so when it is not. |
| Ana Lima | No Social Security number | [`ana`](https://slavingia.github.io/gsa/prototype/?start=ana) | IRS sign-in, not verified. Other ways to verify leads to a passport chip and the IRS’s record of a taxpayer ID. |
| Ana Lima | Verified with a taxpayer ID | [`ana-verified`](https://slavingia.github.io/gsa/prototype/?start=ana-verified) | Login: Your IDs |

Some of these ideas are behind a flag, so the apps stay simple until you ask for one. Choosing a start turns on the flag it needs. A link can too: [`?flags=all`](https://slavingia.github.io/gsa/prototype/?start=verified&flags=all), or names with commas between them.

| Flag | What it adds | Starts |
| --- | --- | --- |
| `computerSignIn` | Approve a sign-in on a computer from the phone, by reading a code off its screen | `computer` |
| `federalCards` | Cards made from a PIV card or a CAC | `piv`, `piv-reader`, `piv-revoked`, `cac` |
| `verifySomeone` | Ask and answer yes-or-no questions | `ask`, `ask-senior`, `ask-property`, `ask-phone`, `answer`, `answer-no`, `rosa-verified` |
| `yourProofs` | Collect proofs, and read an office’s poster | `ready`, `need`, `need-jordan`, `need-casey`, `desk`, `rosa-verified` |
| `sealedFacts` | Prove a limit without sharing the figure | `sealed`, `sealed-over`, `sealed-va`, `sealed-medicare`, `sealed-utah`, `sealed-ssa`, `checker` |
| `medicaidPassport` | Apply for Medicaid with a passport chip and no Social Security number | `medicaid` |
| `betweenJobs` | Use a Utah identity for an unemployment claim, then prove a VA rating and an income limit to a county | `claim`, `claim-first` |
| `returnAlert` | Say whether a tax return filed in your name is yours, before the IRS acts on it. The preparer’s request stops asking for an IP PIN | `return`, `return-stolen` |
| `americaFont` | America’s titles and figures in a serif like America.gov’s. Off, America prints in the phone’s own font | `serif` |
| `satellites` | Now and then a line of satellites climbs across Home’s night sky, small, faint and slow. Nothing moves with Reduce Motion on | `sky` |
| `launch` | At dusk a rocket goes up far away over Home’s line to ask on: a small light and a trail that fades. It carries no name. Nothing moves with Reduce Motion on | `sky` |
| `shootingStars` | Once in a while a shooting star falls across a corner of Home’s sky, in the dark of the night. Nothing moves with Reduce Motion on | `sky` |
| `accountClaim` | Claim a child’s Trump Account from a request in the wallet. Shelved: America claims nothing, so no start turns this on and `?flags=all` leaves it out | None. Only its own name in a link: [`?flags=accountClaim`](https://slavingia.github.io/gsa/prototype/?start=forms&flags=accountClaim) |

Two of them answer the same question in different ways. `sealedFacts` uses a curve federal standards approve, and each seal answers once. `yourProofs` uses BBS signatures, which can be shown any number of times and which those standards don’t approve.

The plain **Login** app has its own flags in `expo/src/flags.ts`. The Amazon Rekognition face check there is for testing, and stays off unless a build sets `EXPO_PUBLIC_LOGIN_FACE_LIVENESS=rekognition`.

The Pages links show these starts once this branch is published. **Login with America**, in the IRS stand-in, opens America. The first time America checks an ID. After that the phone checks your face and hands you back. The face check is acted: it reads nothing.

Utah’s [State-Endorsed Digital Identity program](https://sedi.utah.gov/what-is-sedi/) is law, but [Utah had not issued one to residents](https://sedi.utah.gov/faq/) when this was written, and [the mobile driver license program ends January 1, 2027](https://dld.utah.gov/utah-mdl/). The sign-in imagines a resident who holds one. Utah has not chosen a credential format. The prototype models an ISO mobile document. The Utah, IRS, TSA and CBP interactions here are proposals. [See the sources and the assumptions behind the screens](.github/pr/verify/SOURCES.md).

On a short screen, such as a phone browser with its bars showing, inner screens move their title into the top bar so the fullest ones still fit.

After changing the app, run `npm run lint`, `npm run typecheck`, `npm test`, `npm run export:web` and `python3 scripts/check_web.py` in `expo/`, in that order. Commit the new `prototype/` with your change. The last check taps and drags through the apps as each person, on the phone page. **It has not been brought over to the one-app build yet:** `check_web.py` and `walkthrough.py` still expect three apps and the earlier tabs, and do not pass. Until they are, open the changed screens in a browser at both phone heights and say what was checked. The [script](expo/scripts/check_web.py) lists the commands to install Playwright and Chromium. Run `node --test scripts/mdl.test.mjs` with a Node version that can load TypeScript directly to check the signed test data. `node --test scripts/vouch.test.mjs` does the same for the statement Treasury signs in the Trump Account start. The browser uses Web Crypto to verify the fixture on HTTPS or localhost. If the signature fails or Web Crypto is unavailable, try another document. The web test uses a browser test camera for the permission, capture and cleanup checks.

The sounds are synthesized by `expo/scripts/make_sfx.py`. Edit a recipe there and run `npm run sfx` to regenerate them.

## The sign-in API

Could the identity provider serve an API, with this app as its pages, in place of HTML from Rails? [`docs/idp-api/`](docs/idp-api/README.md) works through it against [GSA-TTS/identity-idp](https://github.com/GSA-TTS/identity-idp): what moves, what stays on the server, what an agency could build itself and what it could not. It is one person's sketch. No agency has asked for it.

```
node idp-mock/server.mjs
cd expo && npm run start:login
```

The first line starts a mock of the API on `127.0.0.1:4180` and a stand-in for a national park's permit page on `127.0.0.1:4190`. It needs Node 22 and nothing else. Press `w`, open **Sign in against the API** on Account, or start from the agency page. Sign in, create an account, reset a password, add and remove sign-in methods, and go to the agency and back. The accounts are invented and the screens offer to fill them in. The mock shows the codes it would have sent.

These are the only screens that take a typed password or code. Never type a real one.

`node --test` in `idp-mock/` runs its tests. `python3 scripts/check_web.py --case api` in `expo/` drives the screens against it.

## A sign-in on a computer

A bank asks your phone when you sign in on a laptop. Could IRS.gov? [Open it](https://slavingia.github.io/gsa/prototype/?start=computer): a computer sits beside the phone, at a stand-in for IRS.gov’s sign-in page. Login.gov’s page offers **Approve on my phone** and a passkey. The phone gets an alert, checks a face, says which site and browser are asking and about where, and then reads a code off the computer’s screen. The computer is signed in, with no password and no texted code, and the session can be ended from Login’s Activity.

It is a scan and not an Approve button because [NIST’s 2025 guidelines](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/#out-of-band) no longer accept an approval by itself, or choosing a number from a list. They require a secret to travel between the screen and the phone. [The design](docs/computer-sign-in/README.md) sets each rule beside what the prototype does, and says what it does not do: it is not phishing-resistant, so a passkey stays the first choice.

One page plays the computer and Login.gov. The alert, Face ID, the camera and the passkey are acted, and the screens say so. The rules of a request are real and tested: `node --test expo/phone/service.test.mjs`. `python3 scripts/check_web.py --case computer` in `expo/` walks all of it. Nothing has run on a phone, and nobody at Login.gov, GSA or the IRS has seen it.

## The gateway

What would it take for a town with a website and no developer to use Login.gov? [`docs/gateway/`](docs/gateway/README.md) works through it: the site's address points at a gateway, the owner lists which paths need a sign-in or a verified identity, and the site receives one signed header saying who is asking. [`gateway/`](gateway/README.md) is that gateway, as a reverse proxy in Node and as a Worker for an edge the site already sits behind. It is one person's sketch. No city has asked for it.

```
node gateway/demo.mjs
```

That starts a mock of Login.gov, the invented City of Anytown's site and the gateway in front of it, on `127.0.0.1:8800`. It needs Node 22 and nothing else. The home page is public, the permit form needs a sign-in and fills in the email, and the records request needs a verified identity. The mock offers two invented people and nothing is typed. Open the city's own port, `8802`, and its protected pages refuse you.

`node --test` in `gateway/` runs its tests against the mock. The gateway has never signed anyone in at Login.gov.

## Login, the production profile

`APP_PROFILE=production EXPO_PUBLIC_APP_PROFILE=production`, run in `expo/` itself, builds a different app from the same code: no wallet, no sample people, no sign-in. The website is where a person signs in and manages their account; the app reads their passport's chip when the website asks, and hands the result back.

```
IDP_PORT=4380 IDP_ORIGINS=http://127.0.0.1:8399 LOGIN_APP_URL=http://127.0.0.1:8399/ node idp-mock/server.mjs   # the mock plays the website
cd expo
EXPO_PUBLIC_LOGIN_SERVER=http://127.0.0.1:4380 npm run export:login
```

Serve `expo/dist/login` on `http://127.0.0.1:8399`, sign in to the mock at `http://127.0.0.1:4380/` with one of its invented accounts, and open `/verify/hybrid_handoff` there. A browser cannot reach a chip, so the browser build reads an emulated test chip and says so. [`docs/production/README.md`](docs/production/README.md) has the scope, the flags, the security design and what has and has not been run. [`docs/production/login-gov-changes.md`](docs/production/login-gov-changes.md) lists what Login.gov would have to change. Nobody at Login.gov has seen either.

## The passport chip reader

`expo/src/chip/` is a working reader for the chip in a passport, written to ICAO Doc 9303. It derives the access keys from the photo page, opens the chip with PACE when the chip offers it and with Basic Access Control when it does not, reads the files over secure messaging, and checks the country's signature on them (passive authentication) against the country signing certificates in the German Master List. `npm test` in `expo/` checks it against the worked example in the standard and against a sample chip, including a changed file, a changed signature, an untrusted signer and a reply altered on the way.

The prototype's story reads a sample chip in software, so the step works in a browser. No browser can reach a real passport's chip, and neither can a simulator: that takes a phone's NFC radio in a native build.

"Read a passport chip" on Login’s Account screen is the reader on its own. In a browser or a simulator it reads a sample passport or a sample identity card. In a native build on a phone with NFC it reads a real passport, identity card or residence permit: type the document number, date of birth and date of expiry printed on it, or the six-digit card access number on the front of a card, and hold the phone to the document. What it reads is shown on that screen and nowhere else. It is not saved or sent. The three details typed to open the chip are kept on the phone for the next try, until **Forget these details** is pressed.

The screen says, in plain words, how the chip was opened (PACE or Basic Access Control, the cipher, the curve or group, and how the key was mapped), whether the chip proved it is the original and not a copy of its files and by which check, and whether the files are the ones the issuing country signed and which list vouched for that country's certificate.

### What the reader does

| Step | What is covered | How it is checked |
| --- | --- | --- |
| Basic Access Control | 3DES, the fallback when a chip has no PACE | Doc 9303 Part 11, Appendix D, and the software chip |
| PACE, generic mapping, ECDH | 3DES, AES-128, AES-192, AES-256 on all eleven standardized curves | Appendix G.1 command by command (AES-128, Brainpool P256r1). Every other cipher and curve: software chip only |
| PACE, generic mapping, DH | The same ciphers on the three standardized groups | Appendix G.2 command by command (AES-128, 1024-bit group). The rest: software chip only |
| PACE, integrated mapping | ECDH and DH, the same ciphers. Not on NIST P-224, whose prime the point encoding does not fit | Appendix H.1 and H.2 value by value (AES-128). The rest, and the command flow: software chip only |
| PACE, Chip Authentication mapping | ECDH with AES-128, AES-192, AES-256 | Appendix I command by command, with the check on the chip's static key. Other ciphers: software chip only |
| PACE password | The machine readable zone, or a card access number | The zone: the appendices. Card access number: software chip only |
| Choosing a protocol | Reads every PACEInfo and PACEDomainParameterInfo in EF.CardAccess and runs the strongest | Unit tests. Domain parameters spelled out by the chip rather than standardized are parsed but tested on no chip |
| Chip Authentication | Version 1, ECDH and DH, 3DES and AES | Software chip only. The standard has no worked example |
| Active Authentication | RSA (ISO/IEC 9796-2, SHA-1 to SHA-512) and ECDSA | The message format against Appendix F. The signatures: software chip only |
| Passive authentication | RSA PKCS #1 v1.5 and RSA-PSS, ECDSA on named and spelled-out curves, SHA-1 to SHA-512 | Security objects signed by OpenSSL, 25 variants |
| The signer's certificate | Its dates, the country certificate's dates, and a revocation list when one is given | OpenSSL fixtures. No revocation list is bundled or fetched |
| Files | Data groups 1, 2, 11, 12, 14 and 15, EF.COM, EF.SOD, EF.CardAccess, EF.CardSecurity. Logical data structure 1.7 and 1.8 | Software chip |
| Documents | Passports (two lines of 44), cards with three lines of 30 or two of 36, long document numbers | Specimen zones in the form Doc 9303 gives, and a sample card |

Terminal Authentication, and so the fingerprints and irises in data groups 3 and 4, is out of scope. A chip releases those only to a reader that shows a certificate chain issued by the document's own country, and countries give those to border and police systems, not to apps. The screen says when a chip holds them and that they were left unread.

RSA-PSS with SHA-224, PACE over a 2048-bit Diffie-Hellman group on a phone or chip without extended-length commands, and DSA signatures are not implemented.

### Which countries

A real document's signer must have been issued by a country signing certificate of its issuing state. Those come from master lists that countries publish: `npm run masterlist` downloads each, checks its signature and its signer, merges them, and rewrites `expo/src/chip/masterlist.ts` and the table in [expo/src/chip/COVERAGE.md](expo/src/chip/COVERAGE.md).

- Bundled: the German Master List from the BSI, and the Dutch Master List from npkd.nl, whose terms allow passing it on under CC BY 4.0 with the source and date named. Together, 660 certificates from 132 issuing states.
- Not bundled: the Italian Master List. Italy publishes it openly but states no terms for passing it on. `npm run masterlist -- it` downloads and merges it on your machine, which adds seven more states. Do not commit the result.
- Not bundled: the ICAO Public Key Directory. It is downloaded by hand from ICAO after accepting its terms. `npm run masterlist -- pkd=<file.ldif>` merges the master lists in a download.
- No openly published master list was found for France, Spain or Switzerland.

A master list is one country's record of the certificates it has checked. It is not a statement by any country in it, and no country, and not ICAO, has reviewed or endorsed this concept. Among larger issuers, South Africa, Pakistan and Hong Kong are in neither bundled list.

### On a phone

To put it on an iPhone, connect the phone and run this in `expo/`. It needs an Apple developer team that has the NFC Tag Reading capability:

```
npx expo prebuild -p ios
npx expo run:ios --device --configuration Release
```

A build signed by another Apple team takes its own bundle ID from `AMERICA_BUNDLE_ID` in `expo/america/.env.local`, which is not committed (`expo/america/app.config.js`). Without it, the bundle ID in `app.json` is used.

On Android, `npx expo prebuild -p android` and `npx expo run:android --device --variant release`, on a phone with NFC switched on.

- iOS finds a chip by the application identifiers in Info.plist, which `app.json` sets, and selects the passport application as it does. The reader selects the top of the card again before it looks for EF.CardAccess, or PACE would never be offered.
- Some identity cards answer only to PACE polling, which iOS 16 added. The NFC library this app uses does not ask for it, so those cards are not found on an iPhone. Passports and most cards are.
- An iPhone gives a read about 20 seconds once the chip is found. Files are read in the largest pieces a short command carries to stay inside that.
- On Android the reader uses IsoDep, which covers both kinds of chip, and raises the reply timeout to 10 seconds, because a chip working out a key can take longer than the default.
- A signature of 2048 bits or more needs an extended-length command. Phones and chips that lack them will fail that one check, and the screen will say so.
- Apple's review asks what the NFC reader is for and to see it working. The usage text is in `app.json`.

### Passport-derived IDs in Apple Wallet and Google Wallet

Apple Wallet and Google Wallet can each hold an ID made from a U.S. passport. Those are not chip reads. The wallet reads the chip once, when the ID is made, and what a verifier later receives is a mobile document (ISO/IEC 18013-5) signed with an issuer certificate the wallet provider names, not the country's signature from the chip. So the two have different roots of trust: a chip read here rests on the issuing country's certificate from a master list, and a passport-derived wallet ID rests on that issuer certificate, which the mobile ID checker in `expo/src/mdoc/` needs in its trust list. Which certificates those are, and the document types the wallets use, are tracked with the rest of the Apple and Google work in [issue 13](https://github.com/slavingia/gsa/issues/13). A chip read proves more about the document, and a wallet ID is far easier to present.

### What has and has not been checked

- **One real document has been read: a U.S. passport, on an iPhone 16 Pro, on 2026-12-15.** It opened with Basic Access Control and 3DES (that chip offers no PACE), all four files read matched the signed list, the RSA signature was valid, and the signer chained to the U.S. country certificate in the bundled master lists. The chip offers no check for a copy. Nothing else has met a real chip: no PACE, no Chip or Active Authentication, no identity card, no Android phone. Those results still come from the standard's worked examples, OpenSSL, or a chip written in software in this repo, and a first real read of each will likely find differences.
- The radio code in `expo/src/chip/nfc.ts` has run on one iPhone against that one passport. The Android path is checked only through a stand-in for the radio.
- The table above says, for each protocol, whether it is checked against a worked example or only against the software chip. The software chip and the reader share their arithmetic, so a mistake in both would not show.
- The arithmetic is plain BigInt and does not run in constant time. That is acceptable for a concept that reads a document its holder is holding. It is not how a product should do it.
- Revocation lists are checked when given, and none is given: the screen says "no revocation list to check".
- Identity cards and residence permits were tested with one sample card. Two-line cards (TD2) are parsed and tested as text only.
- Reads past 32 KB in one file use a different command, which is checked only against the sample chip.
- The sample chips' private keys are in `expo/src/chip/sample.ts`, because a software chip needs them to answer. They protect nothing.

## Checking a mobile ID

`expo/src/mdoc/` checks a mobile driver's license as ISO/IEC 18013-5 describes it. `verifyDeviceResponse` takes the response a phone sent and the session it answered, and checks the issuer's signature, each detail against the digest the issuer signed, the dates, the issuer's certificate against a trust list, and the phone's own signature or MAC over the session. It reports each check, so a screen can say which one failed.

The prototype's sample people hold sample licenses: Jordan's from a sample Ohio issuer and Casey's from a sample Texas one. Ana has none. `npm run mdoc` writes their keys. `npm test` checks the sample licenses, each way of cheating (a changed detail, a changed signature, an untrusted issuer, an expired license, a response made for another session or by another phone), and the worked example in Annex D of the standard, whose issuer signature, digests and MAC all check.

AAMVA publishes the list of states whose mobile licenses it vouches for (its Verified Issuer Certificate Authority List, at https://vical.dts.aamva.org). Its terms do not allow republishing the list or fetching it with automated tools, so this repo does not include it, nothing here downloads it, and the web build trusts only the sample issuers. To check real licenses in a local build, download the list yourself and run `npm run vical -- <file>` (add AAMVA's root and intermediate certificates to check the chain). It checks the list's signature and writes `expo/src/mdoc/vical.local.ts`, which git ignores and the app loads only when it is there.

The sounds are synthesized by `expo/scripts/make_sfx.py`. Edit a recipe there and run `npm run sfx` to regenerate them.

## A five-minute demo

Open [`/prototype/`](https://slavingia.github.io/gsa/prototype/). Keep the same tab open so it remembers the first sign-in. The IRS app is a stand-in. The people, street addresses, records and account numbers are invented, and nothing is typed. On a wide screen, **See both apps at once** puts them side by side.

1. **Sign in to the IRS with Login with America.** Pick **Login with America at the IRS**. Press **Login with America**. America opens. The app says **ID found in your wallet**. Press **Verify with this ID**. The phone’s wallet asks to share four fields; **See the data fields** lists them. Press **Share with America**. The browser checks a signature made with a test key, and you’re back at the IRS. **Verify another way** is there the whole time, and so is a button for each other way to verify.
2. **Sign in again.** Press **Sign out**, then **Login with America**. This time it’s Face ID alone. Tap the alert from America, “Was this you?”, and choose **No, sign them out**. The IRS session ends.
3. **Open America itself.** Press the bar at the bottom for the home screen and open **America**. It is the app that just checked your ID, so there is nothing more to prove. Tap **Where is my refund?** under the greeting. America can’t see into an IRS account, so it offers to ask the IRS app. Press **Ask the IRS**, allow it there with Face ID, and the answer comes back to the chat: the IRS is sending the refund to the bank account on the return. America claims nothing and moves no money.
4. **Let America ask the IRS.** On the home screen pick **America asks the IRS**. Ogden’s Marshall White Center scholarship needs to know if income was $46,771 or less. **Open IRS app** goes to the IRS, which shows the answer and asks before it sends it. America gets the no, and never the amount.
5. **Let the IRS reach you in America.** Pick **The IRS reaches you in America**, sign in, and turn on IRS letters. A banner from America follows. Open it: the IRS says it approved the refund and sends it to the bank account on the return. **Check your refund** goes to the IRS’s own page.
6. **Sign a form.** On Home, tap **What do I need to sign?** and open **Forms**, then **Apply for VA health care**. Answer the two questions left and press **Sign with Face ID**. VA’s answer arrives as a message, with two buttons to reply.
7. **Show an ID.** In **Wallet**, tap the Utah license. It glides up out of the stack. Compare **Age**, **Driving** and **Whole card**. On **Age** press **Show a code**, then **See what they see**.
8. **Fly and come home.** In **Wallet**, press the code button at the top right, choose **TSA checkpoint**, then **Show QR code** and **See the officer’s reader**. The proposed reader gets a name, birth date and photo and keeps nothing. TSA would have to accept this attestation. Carry physical ID. Back in **Show**, open **Coming home**, press **Compare photos** and review the $18 book. Press **Send declaration**. Jordan still needs a physical passport and inspection by a CBP officer. No code scans, no NFC signal is sent and no information goes to an agency.

### Renew Medicaid without paperwork

Start at `/prototype/?start=renewal`. Utah has not agreed to any of this. The case, dates, wages and employers are invented. The phone numbers and address on the Department of Workforce Services page are the real ones from its handout, and nothing contacts them.

1. **Open the notification.** America says Utah’s Department of Workforce Services (DWS) has a Medicaid review due at the end of this month for Sam and Mia. Tap it. If it goes away, the review is under **Benefits**.
2. **Read what would be used.** Who Jordan is, the household, the address, the wages and other coverage each name their source. There is nothing to type. **Add a child** opens Family, and adding Leo makes the household five. **I moved** opens the address change.
3. **Approve.** Press **Approve and renew**. The IRS, Utah wage records and Utah Medicaid answer in turn. Press **See your coverage** for the receipt: both children for twelve more months, and what went to DWS from where, once. The card is in America’s pocket and the share is in **Activity**.
4. **Reuse it.** On the card press **Use this for SNAP too**, then **Approve for SNAP**. The SNAP review uses the same facts.
5. **Say something changed.** Press your initials, then **Start over**. Open the review, press **This changed** on Income and choose **My hours changed**. Approve. DWS asks for one pay stub by the 15th of next month and the children stay covered. **How to send it** lists myCase, phone, mail, fax and an office.
6. **See a mismatch.** Open `/prototype/?start=mismatch`, or press your initials and choose **Start with a wage mismatch** (shown on a tall screen). Utah’s wage records list a second employer. Approving leads to one question about that job, a due date and coverage that continues.
7. **Decline, or renew another way.** Start over and press **Decline**. Nothing is shared and the DWS page says what happens next and by when. **Renew another way** is always on the request. It lists the ways that need no app and says that using the app is optional.
8. **Switch to Casey.** Casey lives in North Carolina and has no review due.

### More to try

- **A different first visit.** Open [`/prototype/?start=casey`](https://slavingia.github.io/gsa/prototype/?start=casey) and continue from the IRS. Choose **Use passport chip**, then **Read passport chip**. This short illustration skips the actual read. In Login, compare the name on Casey’s older North Carolina license with the passport. Open the **Common Access Card** and try sharing a traveler number for one booking.
- **More ways to verify.** From the IRS, continue with Login.gov and choose **Other ways to verify**. Check the dated state list. Try a non-driver ID, a Post Office visit or an agency review without a Social Security number. The proposed review needs other identity evidence. An ITIN alone cannot establish identity. The [IRS directs ITIN holders to ID.me today](https://www.irs.gov/help/creating-an-account-for-irsgov).
- **An ID check you already passed.** Open `/prototype/?start=trump`. America opens on Mia’s Trump Account, already claimed in Treasury’s app, which checked a photo ID and a selfie. Press **Add to Login.gov**, read the four things Trump Accounts would send, and press **Agree and verify**. The browser checks a signature made with a test key. Jordan is verified with no second ID check, Mia’s account is in America under **Family**, and **IRS** on the result signs in with one more tap. **Verify another way** stays on both steps and still brings the account. Treasury and Login.gov have no such exchange, and nothing public says the app’s check has been assessed at Login.gov’s level. [See what was found and what is assumed](.github/pr/verify/SOURCES.md#a-claimed-trump-account-added-to-logingov).
- **Your cards.** In either app, drag a card to another slot or use **Arrange cards** under your initials. Tap the big card to compare addresses and confirm a move by letter. Use the round button on a license to make a phone copy. Withdraw it in Activity.
- **Reset.** Press your initials and choose **Replay the opening** to see the cards settle. **Start over** restores the current person as they began, in every app. **Start unverified** clears the proof and sessions. Both preserve sound and haptic settings. Reloading starts from the URL.

### Records

Start with Jordan Rivera in America, at [`?start=records`](https://slavingia.github.io/gsa/prototype/?start=records). All the names, addresses, decisions and dates are samples. Nothing asks you to type.

1. **See your records.** Open **Records → Social Security**. Read what the agency holds and how to get your record today. Press **Pull a copy**. Compare three years of earnings, check which children are listed and look at the two dates. Only Jordan has this copy.
2. **Download a file.** In a browser that shows **Download**, choose **Full PDF** and download it. Open the file and compare it with the screen. Switch to **Earnings CSV** for a spreadsheet with one row per year and no children’s names. On short screens the format choices say **PDF** and **CSV**. If the button says **Share**, use the save option in the system sheet instead.
3. **Answer an agency request.** Go back to Home, tap **What do I need to sign?** and open **Forms**. Tap the first IRS request, **Name and earnings from Social Security**. The IRS asks for a tax review. Select **2024**, leave **Family link** off and press **Approve once**. The receipt shows Jordan’s name and $69,560. Press **Done** and open **Activity → See details**. The other years and both children stayed out. You can answer a request even if you never pulled a copy.
4. **Share your own copy.** On a phone, return to **Records → Documents → Earnings and family**. Choose a format and press **Share**. The phone’s share sheet offers ways to save the file or share it with an app. The full PDF includes the family names even though the IRS approval left them out. Activity records an export. The wallet can’t see where the file went or take it back.

For another pass, press the initials and choose **Start over**. That restores the current person’s sample records, requests, activity and cards. It leaves files you saved outside the app alone. You can also choose **Casey Morgan** for a fresh start with 13 sources, an earlier name on file and no children listed at the start.

## Other records to try

Use Jordan for these examples unless noted. Start over between them.

- **Read a saved version.** Pull the IRS record under **Income and work**. Tap **Fix** on the **Addresses differ** alert at the top of Home. Compare the Postal Service address with the addresses at the IRS and VA. Approve just the IRS request. The IRS copy in Documents keeps the old address. Use the round info button to check the current source and **Pull a new copy**. The address on the printed license stays put.
- **Narrow or decline a request.** For Casey, open **Names differ**. Review the IRS request, turn off earnings and approve the name alone. Education still has the old name. Close its request to leave it open in Forms, or decline to log the decision without sharing anything.
- **Stop future updates.** In Forms, the IRS and VA each ask for a mailing address from USPS. Approve **Ongoing** for each. In Activity, end **USPS to IRS**. Try **Undo**, then end it again. In Login, open the big card, press **Change your current address**, choose Queens, send the letter and confirm. Back in America, open the new **USPS request**. Only VA still has permission for updates. Approve the forwarding order and look for the separate VA receipt.
- **Check a family link.** Approve the IRS earnings request with the optional family link and ongoing updates. Add Leo through Family. The receipt still lists only Sam and Mia. A new child or earnings year needs new approval.
- **Look at other sources.** Compare principal and interest on a student loan, check Medicare coverage dates or read a VA disability rating. Forms has requests from Education for income and from VA for service dates. Each lists its own purpose.
- **Try a limit.** In Forms, the DMV asks for proof of residence. It refuses a forwarding order before receiving an address. The IRS request for confidential Census household answers is blocked. You can still get your own age search transcript. The DMV request for a passport birth date leaves the original date on the driving record while the office reviews it.

See the [agency guide in the write-up](index.html#agency-guide) for ways to get your records today. The prototype keeps its state in memory. No agency is contacted. Exporting a sample file to your device or share sheet is real.

## More to try with cards

Start with Jordan Rivera again, at [`?start=verified`](https://slavingia.github.io/gsa/prototype/?start=verified).

These steps were written when Login and America were two apps, and have not been walked again since they became one. Every screen is still there, but some are reached differently now: the cards are in **Wallet**, with no Verified person card or Family card in the stack; what was under the initials is behind the person button on Home; Family and Forms open from an answer on Home; and **Show** is the code button at the top of Wallet.

1. Open Login. The verified card drops in, the seal lands, and the cards rise out of the pocket. To see it again, press the round button and choose "Replay the opening".
2. Drag a tucked card. It comes out of the pocket with its face showing, follows your finger and throws a wider shadow, and the others make room. Let go over the pocket to tuck it in somewhere else. Carry it up out of the pocket and let go to open it. Every card opens. To reorder without dragging, press your initials, choose "Arrange cards" and use the arrows.
3. Tap the driver's license. Switch between Age, Driving and Whole card and watch what a checker would see change. Press "Show a code", then "See what they see" for the other side of it. Press Done to return to the license. The passport works the same way.
4. Press the round button at the top right of the license and add it to Apple Wallet. Press Done. A green dot marks the button. The state DMV issued the copy. You can take it back in Activity.
5. Back in your IDs, press the big card and move your finger. It leans toward the touch. Tap it to see a current address kept apart from the one on the ID. Press "Change your current address", send the letter, then confirm it.
6. On America’s home, tap Family. Open Sam’s Trump Account, which shows who can manage it. Press "Add a child" and agree to check the records. Three agencies answer and two agree. Add Leo to Family, press "See your family" and go back to Home.
7. From Home, press "Add a credential or relationship", then "A card from an agency". The Park Service has a free pass for a veteran. Add it, go back, and watch it come up in the pocket and catch the light.
8. Open Login’s Show tab. Tap the car rental request to see exactly which driving details it asks for. Decline and check the decision in Activity.
9. From Home, press "Add a credential or relationship", then "Someone to act for you". Choose what Alex may do and for how long. Ask Alex to accept. In this example Alex accepts right away. Press Done.
10. Press your initials and switch to Casey Morgan. Close Account. In America, Casey has no Family card until you add a child. In Login, tap the Common Access Card, show it at a checkpoint, press Done and share the traveler number with an airline.
11. Press your initials. “Start over” restores the current person’s cards, requests and activity. Sound and haptic settings stay as you set them.

Nothing in the prototype asks you to type. Where a real version would ask for a child’s details or an address, it shows samples. No money moves.

A sample return names the bank it would pay: Chase is a real name, used in words only so a reader recognizes it, and that does not imply endorsement. Larkspur Row Bank is invented.
