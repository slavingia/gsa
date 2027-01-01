# Alerts

A design concept by Sahil Lavingia. Nobody at Login.gov, GSA, Apple or Google has seen it, asked for it or agreed to it. The server is the mock in `idp-mock/`; every account is invented.

The Login app tells a person when their account is signed in to or changed. The alert on the lock screen says that something happened and nothing else. What happened is fetched from the server after the phone is unlocked.

Flag: `accountAlerts`. Routes: `alerts` (the switches) and `notices` (account activity). Code: `expo/src/login/push/`. Mock: `idp-mock/push.mjs` and four endpoints in `idp-mock/rails.mjs`. Walk: `expo/scripts/alerts.py`.

## What the first launch sends

| Kind | When | Default | Why it is in |
| --- | --- | --- | --- |
| `sign_in` | A sign-in to the account completes, anywhere | On | The one thing a person most needs to hear fast. Login.gov emails about a new device today; an alert reaches the phone in seconds and cannot be read by someone in the mailbox |
| `account_change` | Password, email, a sign-in method, identity verification, or a connected website changes | On | The steps someone who got in takes next |

Left for later, each with its reason:

- **Answering a sign-in from the app** ([PR #56](https://github.com/slavingia/gsa/pull/56)). This should be the headline, and it is not in this change: that work is in the concept profile on a branch this one is not built on, and the production app has no screen that answers the question. The contract leaves room: a kind the app does not know still opens account activity, so an older build is never stranded. It would also want Apple's time-sensitive entitlement.
- **Messages from agencies.** They need the sealed-content design in `docs/notifications/` and an agreement with each agency. An agency name in an alert reveals a relationship, which is the thing this contract exists to prevent.
- **Reminders and marketing.** Never.

## When the person is asked

Never at first launch, and never by the app on its own. After signing in, the account page has an **Alerts** row that says Off. That opens one screen with two short rows, what you get and what an alert never shows, with **Turn on alerts** and **Not now**. Only **Turn on alerts** raises the phone's own question.

- **Allowed:** the phone is registered, and the screen becomes three switches.
- **Not now:** nothing is asked, kept or sent. The row stays on the account page.
- **Declined, or switched off later in Settings:** the screen says **Alerts are off** with **Open Settings**. Coming back with notifications allowed finishes turning them on. If the phone had been registered, the next time the account page shows the server is told to drop it.

Android creates its two channels (Sign-ins, Account changes) before it asks, because Android 13 shows no prompt until a channel exists. Creating a channel shows nothing.

## The phone's token

| Moment | What happens |
| --- | --- |
| Turned on | `PUT /api/internal/app/push_device` with the platform, the APNs or FCM token, the kinds and the details switch |
| A switch changes | The same request again. If the server does not take it the switch goes back and the screen says so |
| Apple or Google rotates the token | Sent again with `previous`, so the server replaces one row and never holds two. If that fails (no session, no network) the old token stays recorded on the phone and the next visit to the account page sends it again |
| The account page shows | The phone's token is compared with the one last accepted, and sent only if it differs |
| The session times out | Nothing. The registration belongs to the account, not to the 15-minute session, or no alert would ever arrive |
| Sign out, or Turn off alerts | `DELETE` with the token, before the sign-out is sent, and the phone forgets the choice. The server also drops any phone registered by the session that signs out, so a failed request does not leave one behind |
| The account is deleted | The server drops every phone and all activity |

What the phone keeps: the last token the server accepted and the three switches, in the app's own file with the attestation key identifier. Nothing else.

## What an alert may carry

Version 1. The server builds this; `parse` in `push/contract.ts` reads it and refuses anything else.

```json
{ "aps": { "alert": { "title": "Login", "body": "New sign-in to your account." }, "sound": "default", "badge": 1, "thread-id": "sign_in", "interruption-level": "active" },
  "login": { "v": 1, "kind": "sign_in", "id": "Zk3…" } }
```

```json
{ "message": { "token": "…", "notification": { "title": "Login", "body": "New sign-in to your account." },
  "data": { "login": "{\"v\":1,\"kind\":\"sign_in\",\"id\":\"Zk3…\"}" },
  "android": { "ttl": "3600s", "collapse_key": "Zk3…", "priority": "HIGH", "notification": { "channel_id": "security", "notification_count": 1 } } } }
```

- `body` is one of two fixed lines: “New sign-in to your account.” or “Your account was changed.” No name, email, place, device, website or agency.
- `login.id` is a random identifier for the activity row. It names nothing and is not a link. There is no URL in the payload: the app decides where a tap goes.
- `login.kind` is `sign_in` or `account_change`. A kind the app does not know opens account activity.
- **Show details**, off until the person turns it on, lets `body` be the activity line itself, for example “Signed in to Benefits Desk.” The switch says that anyone who sees the screen can read it. It is the only way a website's name reaches Apple or Google.
- The phone that is signing in is not alerted about its own sign-in.
- No action buttons. An answer given from a lock screen, without unlocking, is not an answer worth having for a security event. So no iOS categories are registered.
- Badge: the server sends the unread count; opening account activity sets it to zero on the phone and the server, and clears delivered alerts.
- In the foreground the alert is shown as a banner with its sound, the same as outside the app.

Apple and Google still learn that this phone has the app and when an alert was sent. That is what a push is. With the server drafts Amazon learns it too, because it passes each alert on.

## A tap

A tap is handed to the same function that decides every other way into the app, `redirectSystemPath` in `+native-intent.tsx`. It accepts a notice only in the exact shape above, holds it in memory, and returns `/notices`. Anything else opens the first screen.

`/notices` shows nothing until the phone's own check passes (Face ID, Touch ID, fingerprint, or the passcode as the phone's fallback). A phone with no screen lock at all has nothing to ask, and goes straight on. Then the app asks the server, over the signed-in session, for account activity. If the session has ended it says **Sign in to see it**, and after sign-in returns to the list. The list has **Review sign-in methods**, and says to change the password on the website: the app has no password screen, and that is a gap.

## What the server would need

In [login-gov-changes.md](login-gov-changes.md#alerts), with the draft server code.

## What has run where

- **Node tests:** the token's life (register, change, rotate, declined, revoked in Settings, sign-out, no token, no network) against the mock server over HTTP; the payload read by the app is the payload the mock builds, for both platforms; hostile payloads and paths; the mock's own rules.
- **A browser (Chromium, 390×844 and 390×664):** every screen, with the phone's question, Settings, the arriving alert and the unlock each acted and marked “Browser harness”. `expo/scripts/alerts.py` checks what the mock recorded after each step.
- **Never run:** `push/native.ts` and `push/unlock.ts` on any phone, simulator or emulator. No token has been issued by Apple or Google, no alert has been delivered, no tap has opened the app, no badge has been set, and Face ID has not gated the list. The mock records what it would send and sends nothing. The `expo-notifications` calls were written against the SDK 58 reference and its type declarations.
- **The server drafts** ([#14278](https://github.com/GSA-TTS/identity-idp/pull/14278), [#14293](https://github.com/GSA-TTS/identity-idp/pull/14293), [#14349](https://github.com/GSA-TTS/identity-idp/pull/14349)): only their own tests, with stand-ins for Amazon, Apple and Google. They have never run with this app or sent anything to a phone.
- A build without `LOGIN_PUSH=1` and `EXPO_PUBLIC_LOGIN_PUSH=1` has no entitlement and shows none of this.

What only Sahil can do is in [alerts-owner-checklist.md](alerts-owner-checklist.md).
