# One notification service for every agency

A design, by Sahil Lavingia, for a push notification service that Login.gov could offer the agencies that already use
it for sign-in. It is a concept. Nobody at GSA, Login.gov, the IRS, Utah, the State Department, Apple or Google has
seen it, asked for it or agreed to it, and every person, case and message in it is invented.

It is built far enough to run: [`notify/`](../../notify/) is the service, [`openapi.yaml`](openapi.yaml) is its API,
[`examples/agency-sender/`](../../examples/agency-sender/) is what an agency would write, the service serves
[a console](../../notify/console/index.html) for an agency's staff and Login.gov's reviewers, and the app has the inbox.
[Any integration can turn it on](#any-integration-can-turn-it-on) is the path from a sign-in integration to a live sender.
[What is real and what is acted](#what-is-real-and-what-is-acted) says exactly how far.

## The idea

An agency that wants to reach someone's phone today has to ship its own app, get it installed, collect a device
token from Apple or Google for each install, run a sender, and build the settings, the inbox and the abuse handling
around it. Most agencies will never do that, and a person does not want forty government apps.

Login.gov is already the one thing those agencies share. When a person signs in to an agency through Login.gov, the
agency receives an identifier for that person that only it holds: a different one at each agency
([`sub`, a UUID unique to the agency](https://developers.login.gov/attributes/)). If the Login.gov app is on the
person's phone, that identifier is enough of an address:

1. The agency calls one API with the identifier it already has, the name of a template it registered, and the
   message, sealed so that only the person's phone can open it.
2. Login.gov maps the identifier to the person's phones, applies the person's choices, and hands a short,
   general line to Apple, Google or a browser's push service.
3. The phone shows that line. The person opens it, the phone checks their face, and the app unseals the message.

The agency never has an app, a device token, or an account with Apple or Google. It learns nothing about the
person's phone. Login.gov carries the message and cannot read it.

## What exists, and what happened to it

| | What it does | What I take from it |
| --- | --- | --- |
| **Notify.gov** (GSA) | A shared service for agencies to send text messages, piloted from 2023 with state and local benefit programs. [GSA described the pilot in December 2024](https://www.gsa.gov/blog/2024/12/17/making-government-text-messaging-more-effective-with-notifygov). In March 2025 [Nextgov reported GSA was preparing to shut it down](https://www.nextgov.com/digital-government/2025/03/gsa-preps-code-shutdown-text-service-government-benefits/403534/) and [Fierce Healthcare reported it would no longer be offered](https://www.fiercehealthcare.com/payers/feds-shutting-down-texting-service-platform-medicaid-benefits). [A retrospective](https://digitalgovernmenthub.org/wp-content/uploads/2026/02/The-Notify-Story.pdf) covers the sunset. | The demand was real and the shared-service shape was right. Text messages cost money per message, pass through carriers in the clear, and need a phone number an agency may not have. A service that depends on a separate budget line can be turned off. This one would be a feature of something agencies already pay for. |
| **The Notify.gov code** | Still public: [GSA/notifications-api](https://github.com/GSA/notifications-api) and [GSA/notifications-admin](https://github.com/GSA/notifications-admin), forks of GOV.UK Notify, archived in August 2026 with a note that a revival should start from [the copies cloud.gov keeps](https://workshop.cloud.gov/cloud-gov/notifications/api). The admin app's own page says GSA stopped offering the service after June 8, 2025. Its staff signed in with Login.gov. A new service began in trial mode, 50 messages a day to its own team, and went live after a memorandum of understanding, with 250,000 message parts free in the first year. | The parts that had nothing to do with text messages carry over, and [the table below](#what-carries-over-from-notifygov) lists them: trial mode, a team and a list of test recipients, templates, a console, delivery states, callbacks, deleting what is no longer needed. What does not carry over is the cost per message, the phone number, the carrier, and a service that can read what it sends. |
| **GOV.UK Notify** | [Email, text and letters for UK public services](https://ndx.digital.cabinet-office.gov.uk/catalogue/govuk/notify) through one API with templates. | Templates, one API and self-service onboarding are why it spread. It has no push channel. |
| **GOV.UK app** | One app for government, in public beta since July 2025. Its [privacy notice](https://www.gov.uk/guidance/govuk-app-privacy-notice-how-we-use-your-data) names a commercial provider, OneSignal, for notifications, and its [roadmap](https://roadmap-for-modern-digital-government.campaign.gov.uk/join-up-services/govuk-app) plans proactive notifications about services a person uses. | The closest relative. It relies on a vendor that sees notification content and usage. Here the middle sees neither the words nor, beyond delivery, the usage. |
| **VA Health and Benefits app** | Push for appointments and secure messages, sent through [VA Notify, which other VA teams call with an API key](https://department-of-veterans-affairs.github.io/va-mobile-app/development/BackEnd/Features/PushNotifications). | The same pattern inside one department: one sender, many teams. It stops at VA's edge. |
| **IRS** | [The IRS app](https://www.irs.gov/newsroom/irs-launches-new-mobile-app-expanding-digital-services-for-taxpayers) offers opt-in email about refund status. The IRS [does not start contact by email, text or social media to ask for personal or financial information](https://www.irs.gov/newsroom/how-does-the-irs-contact-taxpayers) and puts [only general information in unsecured email](https://www.irs.gov/node/58216). | The rule the IRS already follows for email is the rule here for the lock screen: say that something is waiting, never what. |
| **Login.gov today** | Email, and [mailed notices of account changes and proofing attempts](https://login.gov/policy/our-privacy-act-statement) through the Government Publishing Office. No app, no push. | Login.gov already sends security notices. The security category here is that, on a faster channel. |

## Privacy by construction

The rules below are enforced by the shape of the API, not by policy. [The service's tests](../../notify/notify.test.mjs)
check each one.

**The lock screen never carries anything sensitive.** An agency cannot put words on a lock screen. It registers
templates at onboarding, each a single general line in each language ("An update about your refund", "A review is due
soon"), and a send names a template. A request with a `title`, `text`, `body` or `message` field is refused. A person
who does not want agency names on their lock screen can switch them off, and every notice then reads "You have a new
message".

**The message is sealed to the phone.** At enrolment the app makes a P-256 key pair and keeps the private half in
the phone. Before sending, the agency asks for the public keys of the person's phones and seals the message to each:
an ephemeral ECDH key, HKDF-SHA-256, AES-256-GCM. The agency, recipient, category, template and device are bound
into the key and the authenticated data, so an envelope cannot be replayed under another sender or template. The
agency signs each envelope with the key it registered, and the app checks that signature against the directory
before showing a word. Login.gov cannot read a message and cannot forge one.

**It opens after the phone checks who is holding it.** The inbox shows the sender and the lock-screen line. The rest
is decrypted only after Face ID, a fingerprint or the phone's passcode. In the prototype the face check is acted.

**What Login.gov would see and keep.**

| It sees | It never sees |
| --- | --- |
| Which agency sent, to which pairwise identifier, with which template and category | The heading, the message or any link in it |
| The size of the sealed message, and when it was accepted, sent, fetched and opened | The person's name, case number or anything from the agency's file |
| The person's switches and quiet hours | Which other agencies the person uses, beyond those that send |
| An opaque reference the agency may attach, which must not identify the person | |

The service deletes a sealed message when it is opened, cancelled or expired, and at most 30 days after sending.
The record that a notice was sent stays in an append-only log in which each entry carries the hash of the one before.
How long that log is kept is a records question I have not answered ([open questions](#open-questions)).

**What Apple and Google see.** The lock-screen line, the app, the time and the device. That is the price of a
notification on their phones, and it is why the line is general. They never see a sealed message: it is fetched by
the app over its own connection, not carried in the push.

**What an agency learns about a person.** Whether the notice was sent, whether a phone fetched it, and that it was
not delivered. It is not told why. A person with no phone, a person without the app and a person who switched that
agency off all look the same, and the agency's next step is the same: use the channel it would have used anyway. An
agency learns that a notice was opened only when its template declares a receipt, and the app tells the person so on
that notice. Without a receipt, "opened" is reported to the agency as "delivered".

One thing an agency does learn: asking for a person's keys reveals whether they have a phone that would take a
notice from it. The delivery state reveals the same, so hiding it at the key step would only cost a round trip.

## The person's controls

- **Kinds.** Four categories: security alerts, action required, status updates and general. Each has a switch
  except security alerts, which cannot be turned off, because a sign-in the person did not make is the one notice
  that must arrive. A kind that is off still lands in the inbox, without a sound or a banner.
- **Agencies.** A switch for each agency. Off means the agency's notices are not delivered at all and it falls back
  to its other channel.
- **Quiet hours.** Everything but a security alert is held until they end. The agency sees "accepted" throughout,
  not the person's sleeping hours.
- **Inbox.** One list for every agency, with what is new and what was read.
- **"I wasn't expecting this."** On every opened notice. The report goes to Login.gov with one of three reasons. The
  agency sees a count per template, never who reported. The same screen offers the agency's switch.
- **A notification is never the only notice.** Anything with a legal deadline still goes out the way the law and the
  agency's rules require. The delivery state exists so an agency knows when to rely on that. The app says so in
  settings, and the sample agency messages say that paper is coming too.

**Who is responsible when a push does not arrive.** The agency. Push is best-effort on every platform: Apple and
Google promise no delivery, a phone can be off for a week, and a person can turn notifications off in the phone's own
settings where no app can see. The service reports what it knows and makes no promise. An agency that sends a
notice here has not served anybody with anything.

## Against phishing

A government notification channel is worth attacking. A fake "IRS" notice is a problem today because email and text
have no sender anyone can check.

- **Only Login.gov's integrations can send.** An integration authenticates with a signed assertion, the same
  [`private_key_jwt`](https://developers.login.gov/oidc/getting-started/) pattern its sign-in already uses: RS256
  with the certificate it has on file, or ES256 with a message key it registered here. There are no shared secrets
  to leak. Unlike the sign-in token endpoint, an assertion here must carry a `jti`, expire within five minutes and
  works once.
- **The sender is verified on the phone.** The agency's name and seal come from Login.gov's directory, not from the
  message, and the app checks the agency's signature on every notice.
- **Links go only to the agency's registered domains.** The app drops any link that is not `https` on a domain the
  agency registered, and says that it did. Where the app has a screen for the destination, the button opens that
  screen and no browser.
- **It never asks for a secret.** No template and no screen asks for a password, a sign-in code, a Social Security
  number or a payment. The report screen says so, so a person who sees one knows it is false.
- **Limits.** One agency can send one person a small number of notices per category per day (in the prototype: 3
  action required, 6 status, 1 general), so the channel cannot become marketing.
- **Notifications that open the app, not a web page.** A notice cannot be imitated by a text message with a link,
  because a real one never arrives that way.

## The agency API

[`openapi.yaml`](openapi.yaml) is the full description. In short:

| | |
| --- | --- |
| `GET /v1/recipients/{recipient}/keys` | The public keys of the person's phones. Empty when there is nothing to send to. |
| `POST /v1/notifications` | Send, or schedule with `send_at`. Requires `Idempotency-Key`. Returns `202`. |
| `GET /v1/notifications/{id}` | The state and its history: `accepted`, `scheduled`, `sent`, `delivered`, `opened`, `undelivered`, `cancelled`. |
| `DELETE /v1/notifications/{id}` | Cancel before it is sent. |
| `GET /v1/notifications` | List by state or by the agency's own reference. |
| `PUT /v1/webhook` | A URL to be told about state changes, signed with HMAC-SHA-256, as an alternative to polling. |
| `GET /v1/reports` | How many people reported each template. |
| `GET /v1/audit` | The agency's own entries in the log. |
| `GET /v1/directory` | Agencies, their templates, domains and public keys. Public. |

| `GET`, `POST /v1/service` | What this integration has set up. `POST` turns notifications on. |
| `POST /v1/keys`, `DELETE /v1/keys/{kid}` | Add or retire a message signing key. |
| `POST /v1/templates` | Propose a lock-screen line. It is checked by a machine, then waits for a person. |
| `PUT /v1/test-recipients` | Up to ten identifiers a service in trial mode may send to. |
| `POST /v1/go-live` | Ask to send to everyone, saying how people are told when a notification is not delivered. |
| `GET /v1/usage` | What was sent, month by month, and a charge that is always zero. |

- **Templates and categories** are proposed through the API or the console and reviewed by a person at Login.gov,
  because they are the only words that reach a lock screen. A machine refuses a line first if it carries a number,
  an amount, a link, a placeholder, capitals, an exclamation mark or a word a scam would use. A template in review
  can be sent to test recipients. A new version waits for review while the live one keeps sending, and each notice
  records the version it used.
- **Idempotency.** The same key with the same request returns the first answer. With a different request it is
  refused. A retry after a timeout cannot send twice.
- **Rate limits and quotas** answer `429` with `Retry-After`.
- **Expiry.** A notice not fetched by `expires_at` (seven days by default, thirty at most) becomes `undelivered`.
- **Nothing to install.** [`notify/client.mjs`](../../notify/client.mjs) is about sixty lines and uses only Web
  Crypto. [`examples/agency-sender/send.mjs`](../../examples/agency-sender/send.mjs) sends one notice with it.

## Any integration can turn it on

The first version of this design had four agencies written into a file. That is not what "a feature of Login.gov"
means. Login.gov already holds, for every integration, an issuer such as
`urn:gov:gsa:openidconnect.profiles:sp:sso:agency:app`, the agency it belongs to, and the certificates it signs
with ([`service_providers` in identity-idp](https://github.com/GSA-TTS/identity-idp/blob/main/db/schema.rb)). That is
everything needed to let it send.

1. **Turn it on.** The integration calls `POST /v1/service`, signing the assertion with the RSA key behind the
   certificate Login.gov already has. Nothing new is signed on paper and there is no charge. The service starts in
   trial mode with no templates.
2. **Register a message key.** A P-256 key signs the sealed messages, because a phone has to check that signature
   quickly and offline. Login.gov gets the public half. The console can make the pair in the browser and hand the
   private half to the person as a file; it never reaches the service.
3. **Propose a lock-screen line** in English and Spanish, and name up to ten test recipients.
4. **Try it.** In trial mode a service sends 50 notifications a day, only to its test recipients. Notify.gov's
   trial was the same: 50 a day, to your own team.
5. **Ask to go live**, stating how a person is told when a notification is not delivered. A reviewer at Login.gov
   reads the approved lines and that answer. From then the service can reach anyone who has signed in to it.

Afterwards Login.gov can pause one template or a whole integration, which also cancels what was waiting, and report
counts per template are in front of the reviewer when they do.

**One identifier per agency.** Login.gov gives a person the same `sub` at every integration of one agency
([`AgencyIdentityLinker`](https://github.com/GSA-TTS/identity-idp/blob/main/app/services/agency_identity_linker.rb)),
so a second IRS app reaches people by the identifiers the IRS already holds, and USAJOBS cannot use them.

**Keys rotate without a gap.** An integration holds up to three keys. It adds the new one, moves its system over and
retires the old one. A retired key stops signing in at once and stays in the directory for 30 days, the longest a
notice can wait, so the app can still open what it signed.

### What carries over from Notify.gov

| Notify.gov ([notifications-api](https://github.com/GSA/notifications-api), [notifications-admin](https://github.com/GSA/notifications-admin)) | Here |
| --- | --- |
| A service, created by signing up, with a team | An integration Login.gov already has, turned on by its own certificate |
| API key: a shared secret signing an HS256 token, good for 30 seconds either way | No shared secret: `private_key_jwt`, used once |
| Key types `normal`, `team` and `test`; trial mode; a guest list | Trial mode and test recipients. A template in review behaves like a team key: test recipients only |
| Trial: 50 messages a day, to yourself and your team. Go live after a memorandum of understanding | The same trial. Go live after a person reviews the lines and the fallback. No new agreement |
| A template with `((placeholders))`, rendered by the service, versioned | A fixed line, versioned, reviewed. The personal part is sealed by the agency and never seen by the service |
| Statuses `created`, `sending`, `delivered`, `failed`, `temporary-failure`, `permanent-failure`, with the carrier's reason | `accepted`, `scheduled`, `sent`, `delivered`, `opened`, `undelivered`, `cancelled`. No reason is given for `undelivered` |
| A delivery callback with a bearer token, retried on a 5xx or a 429 | A webhook signed with HMAC-SHA-256, retried on the same answers |
| The recipient replaced with `1` and personalisation blanked after sending; rows deleted after 7 days | No recipient address or words to blank. The sealed message is deleted when opened or expired, and the notice 30 days after |
| 250,000 message parts free in the first year, then a per-part cost passed through from the carrier | No per-message cost exists to pass through. `GET /v1/usage` reports a charge of `0.00` |
| Staff sign in to the admin app with Login.gov | The same. In this prototype that step is acted |
| A platform admin sets limits and retention | A reviewer approves lines and go-live requests, and can pause a sender |

### Why it can be free

A text message has a carrier behind it that bills for every part, which is why Notify.gov had an allowance and a
rate. Apple, Google and the browsers' push services do not charge to send. What is left is the cost of running one
more service beside sign-in, a small review desk, and the app, none of which grows with the number of messages. So
the limits here exist to prevent abuse, not to meter: a rate per minute, a few notices per person per category per
day, and the trial.

Whether Login.gov's agreements with agencies allow it to add a feature at no charge is
[an open question](#open-questions), not something this design can settle.

## What depends on Apple and Google

There is no way to wake an iPhone or an Android phone without them. A native Login.gov app would need an Apple
Developer Program membership with the push capability and
[a signing key for APNs](https://developer.apple.com/documentation/usernotifications/establishing-a-token-based-connection-to-apns),
and a Firebase project for [FCM](https://firebase.google.com/docs/cloud-messaging/concept-options). Both cap a
payload at 4 KB, which is another reason the message travels separately. Neither charges per message. Either can
change its terms, and a government service would be one sender among millions.

The web is the exception, and the reason the prototype can send a real push today. [Web Push (RFC 8030)](https://www.rfc-editor.org/rfc/rfc8030),
with [VAPID (RFC 8292)](https://www.rfc-editor.org/rfc/rfc8292) to identify the sender and
[message encryption (RFC 8291)](https://www.rfc-editor.org/rfc/rfc8291), needs no account with anyone. It works in
desktop browsers and in Chrome on Android. On an iPhone it works only for
[a web app added to the Home Screen](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/), since
iOS 16.4, which is too much to ask of most people; Safari has since added
[Declarative Web Push](https://webkit.org/blog/16535/meet-declarative-web-push/). So the web covers desktops, and
phones need the app.

## Accessibility and languages

- The lock-screen line is plain text that the phone's own screen reader speaks. Templates are written at a plain
  reading level and reviewed.
- Each template has a line in each supported language (English and Spanish in the prototype), and the service picks
  by the language the person chose in the app. The sealed message is the agency's to write; an agency that knows a
  person's language sends in it.
- Every control in the inbox, the notice and the settings has a role and a name, switches say their state, and the
  screens were checked at 390 by 844 and 390 by 664. They have not been tested with a screen reader.
- Time-sensitive delivery is reserved for security alerts, so a status update cannot break through Focus.
- People without a smartphone get nothing from this and lose nothing: no agency may make it the only way to be told.

## Costs and risks

- **Cost.** Apple and Google do not charge to send. The cost is running a service with the availability of sign-in,
  an onboarding and template-review desk, and the app itself. That is far less than forty agency apps, and unlike
  text messages it does not grow with volume.
- **A central log of who was told what, when.** Even without content, "Utah DWS sent this person an action-required
  notice on this date" is sensitive. The log is the minimum needed for delivery states and abuse handling, the
  agencies' views are scoped to their own notices, and retention is short. It is still the first thing a privacy
  review should press on.
- **Fatigue.** One channel for all of government could become noisy. Quotas, categories, per-agency switches and the
  report button are the defence, and report counts should be able to cost an agency its template.
- **Dependence on two companies** for the native channel, as above.
- **A new thing to impersonate.** The answer is that real notices are verifiable on the phone and never arrive any
  other way, which only works if agencies stop sending links by text.
- **A lost or shared phone.** The seal protects a message on a locked phone. It does not protect it from someone the
  person lets use their unlocked phone and face.
- **Key loss.** A new phone has a new key. Notices sealed to the old phone cannot be read on the new one, by
  design; the agency's own account still has them.

## Open questions

These are questions, not conclusions. I am not a lawyer and none of this has been reviewed by one.

- **Privacy Act.** Login.gov's records are covered by [a system of records notice, GSA/TTS-1](https://www.federalregister.gov/documents/2024/05/13/2024-10404/privacy-act-of-1974-system-of-records).
  Would a delivery log and device keys fit its categories and routine uses, or need a modified notice? Whose record is
  a notification: the sending agency's, Login.gov's, or both?
- **Can a push ever be official notice?** [E-SIGN](https://www.govinfo.gov/link/uscode/15/7001) sets conditions
  for electronic records where a law requires writing, including consent that shows the person can open the format,
  and the Government Paperwork Elimination Act asks agencies to offer electronic options. Whether either makes a
  notification legal notice for any program is for each program's counsel. The design assumes the answer is no.
- **Section 6103.** [Return information is confidential](https://www.govinfo.gov/link/uscode/26/6103). Does a
  lock-screen line that says only "An update about your refund", shown by Apple or Google, disclose return
  information? Does a sealed message the carrier cannot read change the analysis, or is the fact that the IRS wrote
  to this person itself protected? The IRS's practice for email suggests where the line is; it is not mine to draw.
- **Medicaid and state programs.** Federal rules govern how renewal notices are sent and what electronic notice
  requires. Would a state be allowed to count a push toward any of that? The design assumes not.
- **21st Century IDEA.** [The Act and OMB M-23-22](https://digital.gov/resources/delivering-digital-first-public-experience)
  push agencies toward digital-first, mobile-friendly service. Does a shared notification service fall within what
  Login.gov is authorized to offer and charge agencies for?
- **Records.** Is a notification a federal record, and whose schedule covers the log?
- **Receipts.** Should an agency ever learn that a notice was opened? The design allows it per template and tells the
  person. Never allowing it is simpler and may be right.
- **Who reviews templates,** in how many languages, and how fast? Login.gov's own pages come in English, Spanish,
  French and Chinese; the prototype asks for two.
- **Who at an agency may turn this on?** The certificate proves the integration, not that the program office,
  counsel and privacy officer agreed. The go-live review is where that would be asked, and it asks only one thing
  today.
- **Funding.** If it is free to agencies, it is paid for out of what sign-in already brings in. Is that allowed,
  and is it enough for a review desk?
- **Accounts with more than one person's business:** a parent and a child's benefits, a delegate. The prototype
  addresses one person.
- **Should Login.gov's own security alerts use this,** or stay on a separate path so that an outage of one does not
  silence the other?

## What is real and what is acted

| | |
| --- | --- |
| **Real, end to end** | The service and every rule above, with tests. Onboarding from a certificate to a live sender, template review, key rotation, pausing, usage, and state that survives a restart. The console, driven against the running service by [`expo/scripts/notify_demo.py`](../../expo/scripts/notify_demo.py), which sends as five agencies to three people and checks what each side learns. The agency client and the example sender. A Web Push delivery from the service through Google's push service to Chrome on this computer, shown by a service worker, with the sealed message fetched, verified and decrypted in the app. |
| **Real, against a stand-in** | [`sendApns`](../../notify/native.mjs) speaks HTTP/2 with a signed provider token and [`sendFcm`](../../notify/native.mjs) trades a service account's signature for an access token. Both are tested against local servers that check the signatures and answer as Apple and Google do, including for a token that is gone. They have never reached Apple or Google: that takes a developer account and a Firebase project, named in the environment. |
| **Acted** | Staff sign-in to the console: a person is chosen from a list where Login.gov would sign them in. The "certificate on file" is an RSA key made on first run. On the static site no service runs, so the notices in the three notification starts are written into the app. Each is still sealed to a key made in the browser and opened with Web Crypto when read. The face check passes by itself. The agencies are invented integrations with keys made on first run. |
| **Written, never run** | [`expo/src/notify/native.ts`](../../expo/src/notify/native.ts) and the `with-notify` config plugin wire `expo-notifications` behind `NOTIFY_NATIVE=1` and `EXPO_PUBLIC_NOTIFY_NATIVE=1`. No native build has been made with them. |
| **Not built** | A database: state is one file, written whole. More than one language in the app. Real Login.gov sign-in for the console. More than one reviewer, or any appeal of a reviewer's decision. A person's switches following them to a new phone is built; their sealed notices cannot, by design. |

### Run it

```sh
node notify/server.mjs                       # then open http://127.0.0.1:8793/
node examples/agency-sender/send.mjs         # the IRS sends Jordan Rivera one notice
```

`http://127.0.0.1:8793/console/` is the console, and `/console/demo.html` puts it beside the app in one window.
`python3 expo/scripts/notify_demo.py` starts a service of its own and drives both.

The first opens the app connected to the service as Jordan Rivera. In Notification settings, "Turn on alerts for
this browser" asks the browser for permission and subscribes. The second prints the delivery states as they change.
`--agency utah-dws`, `--template review-due`, `--to casey`, `--at 2026-12-31T15:00:00Z` and `--off-site-link` vary
it, and `http://127.0.0.1:8793/sender/` is the same thing as a page. Keys are made on first run in `notify/.data/`,
which is ignored by git.

### A push in the iOS simulator

Once a native build exists, the simulator can show a notification without Apple's servers. Save this as
`notice.apns`:

```json
{
  "Simulator Target Bundle": "com.sahillavingia.walletconcept",
  "aps": {
    "alert": { "title": "IRS", "body": "An update about your refund" },
    "sound": "default",
    "thread-id": "status",
    "interruption-level": "active"
  },
  "id": "ntf_0123456789abcdef0123456789abcdef",
  "category": "status"
}
```

```sh
xcrun simctl push booted com.sahillavingia.walletconcept notice.apns
```

That is the same payload [`apnsPayload`](../../notify/native.mjs) builds, and it is everything Apple would see.
