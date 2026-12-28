# Signing in without a text message

A design concept by Sahil Lavingia. Nobody at Login.gov, GSA or any agency has seen it, asked for it or agreed to it. The server here is the mock in `idp-mock/`; the accounts are invented.

**Read this first.** NIST’s 2025 guidelines no longer accept the method below. [SP 800-63B-4, section 3.1.3](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/#out-of-band) says that asking for approval on the phone after a comparison is “no longer considered acceptable”, and that “a list of secrets to compare is not sufficient”. Three numbers on a phone is such a list. [The design that follows the 2025 text](../computer-sign-in/README.md) has the phone read a code off the sign-in screen instead, and it replaced this one: the screens described here were taken out of the prototype on December 28, 2026. The server’s side is still in the mock, with its tests. This page is kept as the record of the idea, and of the questions about setup and recovery that the newer design has not answered either.

## The problem

The goal is that Login.gov sends no text messages. A code sent by text is the weakest second step a person can have, and it is the one most people have:

- It can be taken. A phone number can be moved to another SIM, and a code can be read aloud to a caller or typed into a copy of the sign-in page. NIST [restricts](https://pages.nist.gov/800-63-4/sp800-63b.html) authentication over the phone network for these reasons.
- It can be abused in bulk. Anyone can ask a sign-in page to text a number, so a page that sends texts can be made to send them to numbers chosen by whoever profits from the traffic. No account needs to be broken into for that to work.
- It does not arrive for everyone: no signal, a number that changed, a carrier that filtered it, a phone abroad.

A person who already has the app on their phone needs none of it.

## What takes its place

**The app answers.** After the password, the sign-in screen shows a two-digit number. The phone gets a silent-content alert ("Login.gov: Is this you signing in?") and the app shows three numbers. The person taps the one on the sign-in screen, or taps No.

| Property | How |
| --- | --- |
| Nothing is texted | The alert carries no code, number, place or account. The question is read inside the app |
| It is this phone | When the app is added, the phone makes a P-256 key that cannot be exported and signs the server's challenge with it. Every later answer is signed with that key. On a phone the key belongs in the Secure Enclave or StrongBox, released by the face or fingerprint check; here it is a non-extractable Web Crypto key, and the phone build is not written |
| A tap by habit does not let a stranger in | The right number is only on the sign-in screen. The phone is sent three and is not told which. A wrong number counts as No |
| A stranger with the password cannot flood the phone | One question at a time for an account, five an hour, each good for two minutes |
| No gets you somewhere | No ends that sign-in and tells the person to change their password |
| It works with no signal | The app shows a six-digit code ([RFC 6238](https://www.rfc-editor.org/rfc/rfc6238)) to type instead. Its secret is derived on both sides from a key agreement at setup, so it is never sent, by text or otherwise |

This is not phishing-resistant. A person on a copy of the sign-in page can still be shown a number and tap it. A passkey is, and stays the first method offered where one exists. The app's answer is the replacement for the text message, not for the passkey; the same key could later back a passkey-style answer bound to the site, and that is not built.

## Getting from here to none

The server has one setting for text messages, with three values (`MOCK_SMS` in the mock):

| Value | New phone numbers | A number already on an account | Texts sent |
| --- | --- | --- | --- |
| `on` | Can be added | Works | As today |
| `existing` | Cannot be added; the app is offered in the list instead | Works. The account page says "Stop relying on text messages" and leads to adding the app | Falling |
| `off` | Cannot be added | Not offered. The mock refuses to send a text at all | None |

In order:

1. Offer the app as a method, ahead of text messages in the list, and ask the app first for anyone who has both.
2. `existing`: no new numbers. Everyone who signs in by text is asked, after signing in, to add the app, a passkey or an authentication app.
3. Once a person has another method, offer to remove their number, and stop falling back to it.
4. `off`, when what is left can be handled another way.

## What this does not solve

- **People without a smartphone, or who will not install an app.** They need a method that is not a text: a passkey on a computer, a security key, an authentication app, backup codes on paper. Voice calls have the same weaknesses as texts and are not a way out.
- **People whose only second step is a phone number when texts stop.** A password alone must never be enough to add a new method, or the second step protects nothing. The mock stops such a sign-in and says so. How they get back in (a code by mail to the address on file, an in-person check, a waiting period with notice to the email on file) is a recovery design this does not contain.
- **Identity verification that checks a phone number**, and any text sent for a purpose other than a sign-in code. Not looked at here.
- **Delivery.** The alert is one more message through Apple and Google. Where it does not arrive, opening the app shows the question anyway, and the offline code needs no delivery at all.
- **A lost or replaced phone.** The key does not move to a new phone. The person signs in another way and adds the new one, which is why a second method or backup codes are asked for at setup.

## Where it is

| | |
| --- | --- |
| Server | `idp-mock/core.mjs`: `mfa_app`, `setup_app`, `pendingApprovals`, `answerApproval`, the `sms` setting. Tests in `idp-mock/app.test.mjs` |
| Contract | `openapi.yaml`: the two steps and `/api/v1/app/approvals` |
| App | None now. The screens that showed the number, asked the question on the phone and held its key were removed from the prototype. The sign-in screens leave the Login app out of the methods the server offers |
| Run it | `node --test idp-mock/app.test.mjs` |

What has run: the mock, and until the screens were removed, the browser build, with real signatures checked by the server. Nothing has run on a phone, and no alert has been delivered through Apple or Google.
