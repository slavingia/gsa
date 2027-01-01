# Approving a sign-in on a computer from your phone

A design concept by Sahil Lavingia. Nobody at Login.gov, GSA, the IRS or any agency has seen it, asked for it or agreed to it. Login.gov’s side is played by a page in a browser, the IRS page is a stand-in, and the person is invented. Nothing here has run on a phone.

> **Decided on January 1, 2027: use passkeys instead.** On a computer, the browser can show a QR code. The person scans it with their phone and approves with a face, a fingerprint or the phone's passcode. The phone has to be nearby, and a fake site can't use the result. [identity-idp#14147](https://github.com/GSA-TTS/identity-idp/pull/14147) allows it. The server drafts for approving from the phone are closed, and `computerSignIn` is off in both apps. The rest of this page is kept as a record.

## The idea

A bank does it like this: you sign in on a laptop, your phone lights up and asks whether it is you. Login.gov has no app, so it cannot ask. Its [methods today](https://www.login.gov/help/get-started/authentication-methods/) are face or touch unlock, an authentication app, a security key, a text message or phone call, backup codes, and a federal employee’s PIV or CAC.

With Login on a person’s phone, any site that uses Login.gov could ask the phone instead: IRS.gov first, and then every other agency, with no work on the agency’s side. The agency already sends people to Login.gov. What Login.gov does next is its own business.

## What the person does

Open it at [`?start=computer`](https://slavingia.github.io/gsa/prototype/?start=computer). A computer sits beside the phone. On a small screen the phone lies under the computer until it is needed.

1. On the computer, IRS.gov offers **Continue with Login.gov**.
2. Login.gov’s page knows the account this browser used last. It offers **Approve on my phone** and **Use a passkey on this computer**.
3. The page says **Check your phone** and shows a code.
4. The phone gets an alert from Login: “Is this you signing in to the IRS?”
5. Opening it, the phone checks a face. Nothing about the request shows before that.
6. The app says which site is asking, the browser, about where it is, and when it asked.
7. **Yes, scan the code on its screen** opens the camera. The phone reads the code off the computer and sends it to Login.gov. **No, it’s not me** stops the sign-in.
8. The computer is signed in. The session is in Login’s Activity with the browser it is in, and **End session** there signs the computer out.

No password is typed and no code is texted, on either screen.

## Why it is not a plain Approve button

The bank’s version is one tap. It fails in a known way: someone who has a password sends prompts until the person taps Approve to make them stop. Showing a number on the screen and asking the person to pick it from a few on the phone was the usual repair, and it is what [the earlier design in this repository](../idp-api/app-approval.md) did. Its screens have been removed from the prototype, and this design replaced it.

NIST’s 2025 guidelines rule out both. [SP 800-63B-4, section 3.1.3](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/#out-of-band) says of approving on the second device:

> This method is no longer considered acceptable because it increases the likelihood that the subscriber would approve an authentication request without actually comparing the secrets as required. […] Presenting the claimant with a list of secrets to compare is not sufficient to meet this requirement, as the claimant may reasonably guess the secret due to the limited size of the list that can be presented.

What it requires instead is that a secret travels between the screen being signed in on and the phone. The person can type it, or the phone can read a code. So the tap became a scan.

| What the guidelines say | What this does |
| --- | --- |
| A phone that asks for approval “SHALL accept a transfer of the secret from the primary channel and send it to the verifier over the secondary channel”. The person may do it “with the assistance of a representation, such as a barcode or quick response (QR) code” | The code is on the computer’s screen. The phone reads it and sends it back. A tap alone approves nothing |
| The secret is “at least six decimal digits (or equivalent)”, and one under 64 bits needs a limit on wrong tries | 128 bits from the browser’s random source. Wrong ones are counted anyway, and three end the request |
| “In all cases, the authentication SHALL be considered invalid unless completed within 10 minutes”, and a secret is accepted “as valid only once” | A request lasts ten minutes. The right code ends it, and so does a no, a cancel or a third wrong code |
| A verifier that sends push notifications “SHOULD implement a reasonable limit on the rate or total number of push notifications that will be sent since the last successful authentication” | Three alerts for one request and five since the last sign-in. After that the request still waits in the app, with no alert |
| For a phone that counts as two factors, “Each use of the authenticator SHALL require the presentation of the activation factor” ([section 3.1.3.4](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/#mfooba)) | The phone checks a face each time, before it shows anything |
| “Out-of-band authentication is not phishing-resistant”, and “Verifiers SHALL offer at least one phishing-resistant authentication option at AAL2” ([section 2.2.2](https://pages.nist.gov/800-63-4/sp800-63b/aal/#aal2req)) | The passkey is on the same page, as the other button |

Reading those rules against this design is my reading. Nobody who assesses a service against them has looked at it.

## What it does not do

**It does not stop a fake site.** A copy of IRS.gov can start a real sign-in somewhere else and show the real code to the person in front of it. The phone then shows the browser and the place of the machine that asked, which are the attacker’s, and “Say yes only if you are at that computer now.” That is a sentence, not a defence. A passkey is bound to the site’s real address by the browser and cannot be handed to a copy. It stays the first choice wherever a person has one, and this design should sit beside it, not in front of it.

**It does not help someone with no smartphone**, or one who will not install an app. They keep every method Login.gov has now.

**It does not say how the app joins an account**, or what happens when the phone is lost. [The earlier design](../idp-api/app-approval.md) had a setup step, which the mock API still serves, and the same open question about recovery.

**A person who cannot point a camera** would need the other transfer the guidelines allow: a short code on the screen, typed into the app. It is not built.

## What is real here and what is acted

Real, in the sense that it runs:

- The rules of a request are in [`expo/phone/service.js`](../../expo/phone/service.js), with tests beside it (`node --test expo/phone/service.test.mjs`).
- The code on the computer is a real QR code holding a link, `login-concept://approve?r=…&s=…`. The app decodes its pixels, sends only a secret that belongs to the request it is showing, and the computer signs in only when that secret is right.
- The alert carries the request’s name and when it ends. The secret is in the code and nowhere else.
- The app takes a request only from the page that plays Login.gov, and checks each value in it against a short list or a pattern.

Acted, and marked “Browser harness” where a person could take it for real:

- **Login.gov.** One page plays the computer and the service: [`expo/phone/computer.js`](../../expo/phone/computer.js). No server exists.
- **The alert.** The phone page draws it. No push notification is sent.
- **Face ID.** A browser has none. On a phone the app would ask the system.
- **The camera.** The phone page hands the app the picture of the code on the computer beside it. The app does read that picture.
- **The passkey on the computer.** One button, no WebAuthn call.
- **The IRS page and Login.gov’s page.** Stand-ins I drew. “This browser remembers your account” is this concept’s. Login.gov asks for an email address and a password today.
- **The place.** “Near Ogden, UT” comes from the sample person’s address.

## What a real one would need

- **The phone has to prove it is the enrolled phone.** The guidelines require a key provisioned when the app is added and a mutually authenticated channel. A phone would keep that key in the Secure Enclave or StrongBox and release it with the face check. Here the page trusts the frame it started.
- **A place worked out from the browser’s address** is approximate and sometimes wrong, behind a VPN or a mobile carrier. The screen says “Near”, and a real one would have to decide what to show when it cannot tell.
- **The limits belong to the account**, not to one browser, and secrets are compared in constant time.
- **Delivery.** Alerts go through Apple and Google. When one does not arrive the request is still in the app, which is why the computer says so.
- **The alert’s words are fixed.** It names the site and nothing else, and never the browser, the place or the account.

## Where it is

| | |
| --- | --- |
| The request’s rules | `expo/phone/service.js`, tests in `expo/phone/service.test.mjs` |
| The computer | `expo/phone/computer.js`, `computer.css` |
| The phone page’s part | `expo/phone/phone.js`: the computer beside the phone, the alert, the picture for the camera |
| The app’s screen | `expo/login/app/approve.tsx`, `expo/login/components/desk-camera.web.tsx` |
| What the app accepts | `fromService` in `expo/login/links.ts` |
| State | `approval` and `elsewhere` in `expo/src/store.ts` |
| The flag and the start | `computerSignIn` in `expo/src/flags.ts`, `computer` in `expo/src/scenarios.ts` |
| The walkthrough | `python3 scripts/check_web.py --case computer` in `expo/` |

## Sources

- Login.gov, [Authentication methods](https://www.login.gov/help/get-started/authentication-methods/), read December 28, 2026.
- NIST SP 800-63B-4, [section 3.1.3, Out-of-band devices](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/#out-of-band), [section 3.2.5, Phishing resistance](https://pages.nist.gov/800-63-4/sp800-63b/authenticators/#verifimpers) and [section 2.2, Authentication assurance level 2](https://pages.nist.gov/800-63-4/sp800-63b/aal/#authentication-assurance-level-2).
- The QR code is drawn with [`qr`](https://github.com/paulmillr/qr) by Paul Miller, under the MIT or Apache 2.0 license, and read with [`jsQR`](https://github.com/cozmo/jsQR), under Apache 2.0.
