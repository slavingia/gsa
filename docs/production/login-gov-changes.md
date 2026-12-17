# What Login.gov would have to change

The split, to start: **the website is where a person signs in, creates an account and manages it. The app is how they prove who they are with their passport.** The website sends a person to the app at the identity-verification step, the app reads the chip and hands the result back, and the person carries on in the browser. The first part of this page is what that hand-off needs. The second part is the later step, signing in inside the app, which is built and tested in this repo but switched off.

Nothing below has been asked of Login.gov or agreed to by anyone, and nobody there has seen it. File references are to GSA-TTS/identity-idp at `cfe211f` (2026-12-14).

A draft of the server side of the later step exists as code: [slavingia/identity-idp#1](https://github.com/slavingia/identity-idp/pull/1), a draft pull request inside a personal fork. It has not been sent upstream. Its new and changed specs pass under Rails (210 examples, 15 December 2026); the full suite has not run. Where this page says “the draft”, it means that pull request.

## First launch: the hand-off

identity-idp already hands a person from a desktop to a phone to photograph a document: `Idv::HybridHandoffController` makes a link to `/verify/documents?document-capture-session=<uuid>` (`link_for_send_link`), `Idv::HybridMobile::EntryController` takes that UUID and looks up the `DocumentCaptureSession`, the phone uploads, the phone ends on `Idv::HybridMobile::CaptureCompleteController`, and the desktop page polls `Idv::LinkSentPollController` (`GET /verify/link_sent/poll`: 202 while waiting, 200 when there is a result, 410 if cancelled, 429 if rate limited). A link is good for `doc_capture_request_valid_for_minutes` (15). The app uses the same session, the same link shape and the same poll, so the server change is one more way to fill a `DocumentCaptureSession`.

### What the website does

1. On the page where a person chooses which ID to use (`idv/choose_id_type`), one more choice: **Use the Login app to read your passport chip.**
2. Choosing it sets `requested_at` on the `DocumentCaptureSession`, as sending the text message does today, and shows a link and the same link as a QR code:

```
https://<login.gov host>/verify/passport_chip?document-capture-session=<uuid>
```

3. The page waits and polls `/verify/link_sent/poll` exactly as `idv/link_sent` does. A chip result stored on the session turns the poll to 200 and the person carries on.
4. `GET /verify/passport_chip` in a browser, which is what a person without the app gets, is a page that says what the app is and where to get it.

For the link to open the app, the host has to serve `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json` naming the app and the path `/verify/passport_chip`. `config/routes.rb` has neither today. A custom scheme is not a substitute: any app can claim one.

### What the app sends

The app has no account session. The UUID in the link is the session reference, as it is for the phone browser today.

```
GET /api/verify/passport_chip?document-capture-session=<uuid>          X-Login-App: 1
-> 200 { "nonce": "<base64url>", "expires_in": 300 }          and a session cookie that holds the nonce
-> 404 no such session, or it has expired        -> 410 cancelled        -> 429 rate limited
```

The app keeps the cookie and sends it back with the `POST`; a nonce is only good from the client that asked for it. Two optional keys may ride on the `200`: `"portrait": true` (include data group 2, see below) and `"digital_id": { … }` (which wallet presentations this server can check, see below).

The app then reads the chip, and sends:

```
POST /api/verify/passport_chip          Content-Type: application/json, X-Login-App: 1, X-Login-App-Attestation: v1.…, the cookie
{
  "document_capture_session_uuid": "<uuid>",
  "nonce": "<from the GET>",
  "sod": "<base64 EF.SOD, the document security object>",
  "data_groups": { "1": "<base64 DG1>", "14": "<base64 DG14>", "15": "<base64 DG15>" },
  "device": { "access": "PACE" | "BAC", "clone_checks": [ { "method": "Chip Authentication" | "Active Authentication", "ok": true } ] },
  "active_authentication": { "signature": "<base64>" }     present when the chip has DG15
  "digital_id": { "format": "…", "response": "…" }          optional
}
-> 200 { "verified": true }          may add "next": "selfie"
-> 422 { "verified": false, "error": "<code>" }
-> 404 / 410 / 429 as above
```

- `data_groups` holds only the groups the chip has among 1, 14 and 15, and `"2"` (the photo) only when the server asked with `portrait: true`.
- The answer carries no personal data and no address to go to. The app shows “Return to your browser” itself. The name and date of birth go into the `DocumentCaptureSession` result, where the browser’s signed-in session reads them as it does after a photo upload.
- `error` is one of `attestation`, `nonce`, `clone_check`, `active_authentication`, `data_group_hash`, `signature`, `untrusted`, `expired_certificate`, `revoked`, `mrz`, `expired_document`, `unsupported_document`, `data_group_missing`, `portrait_missing`, `malformed`, `chip_read_missing`, or a code starting with `digital_id`. The app has a sentence for each (`REFUSED` in `expo/src/login/handoff.ts`) and a general one for a code it does not know. A missing attestation header is `422` with `attestation`.
- No authenticity token: the request does not act on an account session.

**Attestation.** The header is the one described further down, with one difference: `client_data.challenge` is the chip nonce itself, not a value from `/api/internal/app_attestation/challenge`. `client_data` also signs the method, the path and the SHA-256 of the exact JSON body, so it covers the evidence. This is the request where attestation matters most: the server can check the country’s signature itself, but only the phone can check that the chip is not a copy.

**The copy check.** At least one clone check must be reported and all must be `ok`. The server cannot repeat Chip Authentication, so for that it rests on attestation. It can check Active Authentication itself, and with the `boundActiveAuthentication` flag on (it is, in the production profile) the app gives it what it needs:

- The app does not draw a random challenge. It sends the chip `RND.IFD` = the first 8 bytes of `SHA-256("login-passport-chip-active-authentication-v1:" + nonce)`, the string in ASCII and the nonce exactly as the GET returned it.
- It forwards the chip’s answer to `INTERNAL AUTHENTICATE` unchanged as `active_authentication.signature`, base64. It sends the field only when the chip has data group 15.
- The server derives the same 8 bytes from the nonce it issued, takes the public key from DG15 (after checking DG15’s hash against the security object), and verifies. For an EC key the signature is plain `r || s` (BSI TR-03111) over the 8 bytes, with the hash named in DG14’s `ActiveAuthenticationInfo`; if none is named, try the one that fits the curve’s size first and then the others. For an RSA key it is ISO/IEC 9796-2 scheme 1 with partial recovery: open the signature with the public key (the standard lets the chip send the smaller of the result and the modulus less the result, so try both), expect header `6A`, trailer `BC` (SHA-1) or `xxCC` (`34` SHA-256, `35` SHA-512, `36` SHA-384, `38` SHA-224), and the digest must equal the hash of the recovered `M1` followed by the 8 bytes (Doc 9303 part 11, section 6.1).
- If DG15 is among the data groups and the signature is missing or does not verify, the answer is `422` with `active_authentication`. If the chip has no DG15 the field is absent and nothing changes.

`verifyActiveAuthentication` in `expo/src/chip/activeauth.ts` and `checkEvidence` in `expo/src/chip/evidence.ts` are that check in this repo, and the mock (`chipSigned` in `idp-mock/rails.mjs`) does it with Node’s own crypto. It has run against this repo’s emulated chip, EC and RSA. It has not run against a real passport: the read that was proven on one drew a random challenge, and the concept profile still does. Eight bytes is all the protocol allows, so the binding is 64 bits; the nonce is single-use and expires in five minutes.

**Which passports.** The draft’s issuing-source check passes only U.S. passports today, and the choice appears only on the choose-your-ID page. The app reads any ICAO chip; the server decides.

### The server drafts this is matched to

Three draft pull requests in a fork carry the server side: [the chip read](https://github.com/slavingia/identity-idp/pull/2), [wallet IDs](https://github.com/slavingia/identity-idp/pull/3) and [the face picture and passkey](https://github.com/slavingia/identity-idp/pull/4). Their new and changed specs pass under Rails (15 December 2026); the full suite, feature specs and the front-end script have not run, and no real chip, wallet answer or phone has been through them. The app, the mock (`idp-mock/rails.mjs`) and this page follow their shapes.

Every `GET` below issues a single-use nonce that is also the challenge of the attestation over the `POST` that answers it, and the server keeps one such challenge per session. So the app asks immediately before each `POST`, and the `GET`’s cookie comes back with the `POST`.

### A wallet ID has its own address, and whose account this is

```
GET  /api/verify/digital_id?document-capture-session=<uuid>
-> 200 { "nonce": "...", "expires_in": 300,
         "digital_id": { "apple_identity_document": true, "openid4vp_dc_api": { "request": "<JSON string of {requests:[…]}>" } } }
-> 404 when the server does not offer it

POST /api/verify/digital_id             X-Login-App-Attestation, challenge = nonce
{ "document_capture_session_uuid": "<uuid>", "nonce": "...", "digital_id": { "format": "...", "response": "..." } }
-> 200 { "verified": true }  |  422 { "verified": false, "error": "attestation" | "nonce" | "digital_id_..." }

GET  /api/verify/passport_chip?document-capture-session=<uuid>
-> 200 { "nonce": "...", "expires_in": 300, "account": "j***@example.com", "portrait": true }
```

- A wallet ID is a path of its own, with its own hand-off link (`/verify/digital_id?document-capture-session=<uuid>`). The chip address neither advertises nor accepts one. On opening a link the app asks both addresses; a `404` from one means that path is not offered, and a `404` from both means the link has expired.
- `account` is a masked form of the account that started the hand-off, 3 to 64 printable ASCII characters. The app shows it as one line, “For j***@example.com”, before anything is read. It is there because a hand-off link can be forwarded: someone who starts a hand-off and sends the link to another person would otherwise have that person’s passport or wallet ID land in the sender’s session, and the app alone cannot tell. The hint lets the person see whose account they are about to prove. It does not close the hole. Login.gov would decide whether the website should also confirm, after the hand-off, a detail only the account holder knows, and how much of the address a hint may show. The wallet address does not send a hint yet; it should.
- What the app does when the wallet route is not there. The server not offering it: no wallet button, the scan alone. The phone or its system too old: the same, with one line saying so. No ID in the wallet yet: the scan first, and a second button that opens the wallet maker’s own help page on adding one (Apple and Google document no supported link into set-up that an app may open). The person declines the wallet sheet: “Nothing was shared.” and both buttons stay. The server refuses the response: a screen with the refusal in one line and the scan as the way on.

### What each path proves

Three paths. Read against NIST SP 800-63A-4 (section 4 for the IAL requirements, section 3.1.11 for biometrics) on 2026-12-15. Only what those sections say is quoted.

| Path | What it proves | Level |
| --- | --- | --- |
| Passport chip read alone | The document is genuine and unaltered: “SUPERIOR evidence SHALL be validated through the cryptographic verification of the evidence contents and the issuing source”. It says nothing about who is holding it. | A chip read alone never satisfies facial match. In the server draft it lands at Login.gov’s existing verified-without-facial-match level; which tier that should be is an open question for Login.gov. In NIST’s terms it is evidence collection and validation for IAL1 (“One piece of … SUPERIOR evidence”). IAL1 also requires that the provider “SHALL verify the applicant’s ownership of one piece of evidence”, for example by “a confirmation code delivered to a validated address associated with the evidence”, and validate the core attributes against an authoritative source. A chip read does neither; the website’s later steps would have to. |
| Chip read, then a face picture the server compares with the chip’s photo | The above, and that a live face matches the portrait the issuing state signed. | A candidate for IAL2 by the biometric pathway, and only when the server’s comparison and presentation attack detection meet section 3.1.11: a 1:1 “False match rate: 1:10,000 or better” and “False non-match rate: 1:100 or better”, and presentation attack detection that meets “the impostor attack presentation accept rate (IAPAR) performance metric of <0.07”, tested to ISO/IEC 30107-3. The app’s own head-turn prompts do not meet that; see below. |
| Wallet ID (Apple Wallet or Google Wallet) | Possession of a credential behind the phone’s own unlock, whose issuer compared a face with the passport when it was set up. For SUPERIOR evidence the IAL2 Digital Evidence Pathway allows “confirming the applicant’s possession of the evidence through the use of a local activation factor and the presentation of a cryptographically verifiable attribute bundle”, and notes that ePassports themselves do not support this and “must be verified through one of the other pathways”. | IAL2 by that pathway, subject to Login.gov’s own decision on whether a wallet issuer’s face match stands in for its facial match, and only once the server can verify the presentation. |

Two cautions about the labels:

- “IAL1” in NIST’s current text includes proofing. In Login.gov’s own request values the legacy `http://idmanagement.gov/ns/assurance/ial/1` means sign-in only, and its tiers are `urn:acr.login.gov:auth-only`, `urn:acr.login.gov:verified` and `urn:acr.login.gov:verified-facial-match-required` (`lib/saml_idp_constants.rb` in identity-idp). Which of those each path can support is Login.gov’s decision, not this document’s.
- The table is a reading of the text, not a conformance claim. Nothing on a screen names a level.

### The camera reads the two lines; nothing of the page is sent

Before the chip read the app points the camera at the photo page and reads the two machine-readable lines, in place of typing three fields. This changes nothing on the wire. The recognised text is checked on the phone (`expo/src/chip/mrz-scan.ts`: every check digit, the same reading on three frames in a row), the passport number, date of birth and expiry date become the chip’s access key, and they are dropped when the read ends. No frame and no picture of the page is stored or sent. “Type it instead” stays for pages that will not read.

### The face picture

After a chip read the server may answer `"next": "selfie"`. The app then takes one picture of the person’s face and posts it. The server does the comparison and the liveness decision through whichever vendor Login.gov chooses ([the comparison](face-match-vendors.md)); the app holds no vendor credentials and calls no vendor.

```
GET  /api/verify/passport_chip   -> 200 { ..., "portrait": true }          portrait: send data group 2
POST /api/verify/passport_chip   with data_groups["2"]   -> 200 { "verified": true, "next": "selfie" }

GET  /api/verify/passport_chip/selfie?document-capture-session=<uuid>
-> 200 { "nonce": "...", "expires_in": 300 }                may add "capture": { "kind": "aws_face_liveness" | "azure_face_liveness", ... }
-> 422 { "verified": false, "error": "chip_read_missing" }  no portrait is held for this session

POST /api/verify/passport_chip/selfie                X-Login-App-Attestation, challenge = nonce
{ "document_capture_session_uuid": "<uuid>", "nonce": "...",
  "selfie": { "image": "<base64 JPEG, at most 4 MB>",
              "liveness": { "provider": "head-turn-v1",
                            "transcript": { "provider": "head-turn-v1", "started": "<ISO time>",
                                            "steps": [ { "ask": "left", "shown_ms": 0, "met_ms": 900, "yaw": -22 }, ... ] } } } }
-> 200 { "verified": true }
-> 422 { "verified": false, "error": "selfie_no_match" | "selfie_not_live" | "selfie_liveness_unavailable" | "selfie_unavailable" | "selfie_malformed" | "chip_read_missing" | "nonce" | "attestation" }
-> 429 after too many tries
```

- Two things the app sends or expects that the server draft does not have yet, asked of it here: `selfie.liveness` (the draft ignores it; it should at least be logged with the result), and a `selfie_quality` error for a picture too poor to compare, which the app already has a sentence for.
- A `capture` in the `GET` means the server’s vendor wants its own capture component. The app has none, says the check needs the website, and the person finishes there.
- The server’s rule is that a match without a liveness judgment does not pass (`selfie_liveness_unavailable`). So with a matcher that only compares, nothing passes: the head-turn prompts below are not a judgment the server accepts, and should not be.
- The server already holds data group 2 from the chip post and has checked its hash against the security object. It compares the picture with that portrait. The app never shows or keeps the portrait and does not decode it; the bytes go from the chip to the request. The portrait in a passport chip is usually JPEG 2000, which the server or its vendor has to be able to read.
- `liveness.provider` names what produced the evidence. The app’s default, `head-turn-v1`, asks for two or three head turns in a random order, watches the pose with the phone’s own face detector, and sends what it asked and when each was met. **That is a prompt, not proof.** A phone’s own verdict cannot be trusted by a server, and an on-device challenge alone does not meet the presentation attack detection requirement quoted above. The server decides from the picture, and a vendor’s liveness product would replace this provider: see the seam in [the vendor comparison](face-match-vendors.md).
- After too many tries the app sends the person back to the website. “Finish without it” is always there: the chip read was already accepted, and the website carries on with what it has.
- The website decides whether to wait for the face step. The mock’s page moves on as soon as the chip read is accepted.
- This is biometric data. What the server and its vendor keep, and for how long, is a question for Login.gov: section 3.1.11 requires “explicit informed consent”, “a documented and publicly available deletion process and default retention period”, and public test results. The app shows one line before the camera opens; the consent wording is Login.gov’s to write.

### A passkey, once verified

After a verified result the app asks whether a passkey is on offer. The person is signed in on the website, not in the app, so the server binds the offer to the capture session and only holds what the app makes.

```
GET  /api/verify/passport_chip/passkey?document-capture-session=<uuid>
-> 200 { "nonce": "...", "expires_in": 300,
         "public_key": { "challenge": "<base64url>", "rp": { "id": "secure.login.gov", "name": "Login.gov" },
                         "user": { "id": "<base64url>", "name": "j***@example.com", "display_name": "j***@example.com" },
                         "pub_key_cred_params": [...], "authenticator_selection": { "user_verification": "required", ... }, "attestation": "none" } }
-> 404 when not offered

POST /api/verify/passport_chip/passkey               X-Login-App-Attestation, challenge = nonce
{ "document_capture_session_uuid": "<uuid>", "nonce": "...",
  "attestation_object": "<base64>", "client_data_json": "<base64>", "transports": "internal,hybrid", "device_name": "iPhone" }
-> 200 { "verified": true, "pending": "browser_confirmation" }
-> 422 { "verified": false, "error": "attestation" | "nonce" | "passkey" | "passkey_user_verification" }
```

- The app creates a platform passkey for `rp.id` (AuthenticationServices on iPhone, Credential Manager on Android) and posts the registration response.
- **The passkey is not added to the account by the app.** The server verifies and holds it, and the signed-in browser confirms it. Otherwise a forwarded hand-off link would let its holder add a way to sign in. The app’s last line is “Passkey made. Confirm it in your browser.”
- It needs `webcredentials:<domain>` in the app’s associated domains and the association files from fork PR #1 served by that domain. Without them the system refuses to make the credential. None of this has run: it needs Login.gov’s domain and a real phone.
- The passkey works wherever Login.gov’s web sign-in runs. The app has no sign-in screen and does not need one for this.

| | Passkey (this step) | The key bound to the phone (flagged off) |
| --- | --- | --- |
| Where the private key lives | The platform’s password manager; it syncs through iCloud Keychain or Google Password Manager | The Secure Enclave or StrongBox of one phone; it cannot leave |
| What NIST SP 800-63B-4 says | Appendix B: “Syncing authentication keys inherently means that the key can be exported. Authentication at AAL2 may be supported subject to the above requirements. However, syncing violates the non-exportability requirements of AAL3.” | AAL3 needs “a non-exportable private key”; this is the design that could meet it |
| Lost phone | The passkey is on the person’s other devices | The key is gone; the account needs another method |
| State | Written, type-checked, acted in the browser harness; never run on a phone | Written, compiled, off |

### Tying the person to the passport

**A chip read proves the passport is genuine. It does not prove the person holding the phone is the person in it.** Two things can: the face picture above, compared by the server with the chip’s own photo, and a wallet ID, whose issuer made that comparison at set-up. A chip read with neither is document evidence only.

**The chip’s photo.** If the server answers the `GET` with `portrait: true`, the app includes data group 2 and the server checks its hash against the security object; without it the answer is `422` `portrait_missing`.

### What the server checks

1. The session exists, is not expired or cancelled, and the nonce is the one it gave this client for it.
2. The attestation header, with the nonce as its challenge.
3. Passive authentication: each data group’s hash is in the security object, the document signer’s signature over it holds, and the signer chains to a country signing certificate the server trusts and has not revoked. `expo/src/chip/evidence.ts` in this repo is the same check, with tests.
4. The machine readable zone’s check digits, the document type, and that the document has not expired.
5. At least one clone check, all `ok`.
6. When DG15 was sent, the chip’s Active Authentication signature over the challenge derived from the nonce.

Then it stores a result on the `DocumentCaptureSession` and the poll turns to 200.

A draft of this exists as code: [slavingia/identity-idp#2](https://github.com/slavingia/identity-idp/pull/2), a draft pull request inside a personal fork, stacked on #1 and not sent upstream. Its new and changed specs pass under Rails (424 examples, 15 December 2026); the full suite has not run. Nobody at Login.gov has seen it. The mock in this repo (`idp-mock/rails.mjs`) answers the same routes in a test mode that does not check the country’s signature.

### What this leaves out of the first launch

Signing in from the app, creating an account in the app, and the account pages. Those need something in place of reCAPTCHA and depend on the website’s markup; the hand-off needs neither. They are the next step, below.

## Opened cold: sign up, sign in and verify inside the app

Most people will meet the app from the website, mid sign-in, through the hand-off above. Some will find it in a store and open it with nothing. For them the app is the signed-in client: it creates the account or signs in, then runs identity verification, start to finish.

It does this without a screen per step. The app asks for a page with `X-Login-App: 1`, the server answers with a description of that page (the idea in [fork PR #1](https://github.com/slavingia/identity-idp/pull/1), `NativeAppPage`), and one native renderer draws whatever is described (`expo/src/login/pages.ts`, `render.tsx`, `app/page.tsx`). A step Login.gov adds or changes next year works without an app release. **None of this has run against a real Login.gov server**: the public sandbox refused account creation without a reCAPTCHA token (below), so in-app sign-up depends on the attestation exemption in fork PR #1 being adopted. Everything personal a person types goes to the same endpoints the website's own pages post to, and nowhere new.

The app knows three addresses and no field names: `/` (sign in), `/sign_up/enter_email` (create an account) and `/verify` (verify identity). Everything else comes from the descriptions, redirects and links.

### What the page description must carry (version 2)

Version 1 in the fork draft carries the heading, alert, errors and each form's fields as `{name, type, value, checked}`. That is enough for a client that already knows every form. A renderer that knows none needs the rest. All additions are optional and additive; the app accepts `v` 1 or 2 and treats anything else as a page it cannot draw.

```
{ "v": 2, "screen": "idv_ssn", "path": "/verify/ssn", "csrf_token": "...",
  "heading": "Enter your Social Security number",
  "alert": null, "errors": [],
  "step": { "current": 3, "total": 5, "label": "Verify your information" },
  "body": [ { "type": "text", "text": "..." },
            { "type": "list", "items": ["...", "..."] },
            { "type": "code", "text": "ABCD-1234-..." }            or "items": [...]
            { "type": "facts", "facts": [ { "label": "Name", "value": "..." } ] } ],
  "forms": [ { "id": "", "action": "/verify/ssn", "method": "put", "legend": null,
      "fields": [ { "name": "authenticity_token", "type": "hidden", "value": "..." },
                  { "name": "doc_auth[ssn]", "type": "text", "value": "", "checked": false,
                    "label": "Social Security number", "hint": "000-00-0000", "error": null,
                    "mask": "ssn", "autocomplete": "off", "max_length": 11, "required": true } ],
      "submits": [ { "label": "Continue", "primary": true }, { "label": "Send another code", "name": "resend", "value": "1" } ] } ],
  "links": [ { "text": "Get a letter instead", "href": "/verify/by_mail/request_letter" },
             { "text": "Privacy and security", "href": "/app/documents/privacy" } ],
  "webauthn": null,
  "capture": null,
  "data": { "email": "...", "identity_verified": false } }
```

| Key | What the app does with it | Where the server would get it |
| --- | --- | --- |
| `fields[].label`, `hint`, `error` | The field's label, placeholder and the message under it | The `<label>`, `.usa-hint` and `.usa-error-message` tied to the input |
| `fields[].type` | `text`, `email`, `password`, `tel`, `number`, `textarea`, `checkbox`, `radio`, `select`, `hidden`; anything else is drawn as text | The input's type |
| `fields[].mask` | `ssn`, `phone`, `code`, `date`, `zip`: keyboard and formatting. The server still validates | Known per field; a data attribute on the input would do |
| `fields[].options` | For `select`: `[{value, label}]`, drawn as a list of choices | The `<option>` elements |
| A radio or checkbox's `label`, `hint` | The choice's words | Its `<label>` |
| `fields[].autocomplete`, `max_length`, `required` | Passed to the system keyboard and password manager | The input's attributes |
| `submits[]` | One button each. `primary` is the filled button at the foot of the screen; a `name` and `value` are posted with it | The form's `<button>`s; the first, or the one marked big, is primary |
| `step` | "3 of 5" at the top | The step indicator component's current step |
| `body` | Paragraphs, lists, a code to keep, and label and value pairs, in order | The page's main content outside its forms |
| `links` | Inside links open as the next page; `external` ones leave the app | Anchors in the main content |
| `fields[].type: "lookup"` with `lookup: {path, param}` | A search box: the app posts `{<param>: <what was typed>}` as JSON to `path` (same origin only, with the CSRF and attestation headers), draws `results: [{value, label, hint}]` as choices and shows `message` when there is one, and posts the chosen `value` under the field's name untouched | The Post Office search, `POST /verify/in_person/location/search` |
| `fields[].group`, `input_mode`, `pattern` | `input_mode: numeric` picks the number pad. Masks `month`, `day` and `year` are the parts of a date asked for as three fields | The fieldset legend and the input's attributes |
| A form with `id: "sign_out"` | Drawn as "Sign out" at the top of the page, not among the page's buttons | Added to every signed-in description |
| `links[].label` | Read by the screen reader. A link whose label ends with the value of a `facts` row becomes that row; otherwise the label is shown in place of `text` | The link's accessible name, where it differs |
| A long `select` | More than five options collapse to one row that opens the list (the states) | |
| `submits[].primary: false` | Never the filled button (deleting a sign-in method) | The button's class |
| `body[].type: "heading"` | A second-level heading | `<h2>`, `<h3>` |
| `body[].type: "barcode"` with `format: "code128"`, `value`, `text` | A Code 128 barcode drawn by the app from the digits, with the readable number under it. Any other `format` is not drawn | The figure the site renders as an image |
| `webauthn` | A passkey, made or used by the system, below | The options the page's script reads |
| `data.pending` | `letter` or `in_person`: what is still to do | The pending profile or enrollment |
| `data.in_person.path` | On the document step: where the Post Office search is. The app's own document screen shows "Verify in person instead" | `NativeAppInPersonConcern` |
| `links[].external` | An `http(s)` link marked external is **not opened**: the app shows its words and its address as text. Another scheme (`otpauth:`) is handed to the app that owns it | Host differs from the request's |
| `script: true` | The app says the step is not in this version and offers the way back. It opens nothing | `NativeAppPage::SCRIPT_CONTROLLERS` |
| `capture` | The document step, below | |
| `screen` | A name for the step. The app uses it only for `account` and for analytics; it draws from the rest | `NativeAppPage::SCREENS`, extended with the `idv/*` controllers |

Version 1's map of screens stops at sign-in and account set-up. It needs the identity verification controllers adding (`idv/welcome`, `idv/agreement`, `idv/how_to_verify`, `idv/ssn`, `idv/verify_info`, `idv/phone`, `idv/otp_verification`, `idv/enter_password`, `idv/personal_key`, `idv/by_mail/request_letter`, and the error pages under `idv/session_errors` and `idv/phone_errors`), which means the concern that renders the description has to be included in `Idv` controllers too.

### The document step

The step where the website shows the camera or the hand-off code is the one step the app does natively. When the signed-in app reaches it, the description says so:

```
{ "v": 2, "screen": "idv_document", "path": "/verify/choose_id_type",
  "capture": { "session": "<document capture session uuid>", "next": "/verify/ssn" } }
```

The server makes a document capture session for the signed-in user, as the hybrid hand-off does, and names it. The app then runs exactly the hand-off flow against it: the wallet ID at `/api/verify/digital_id`, or the passport chip at `/api/verify/passport_chip` with the face picture after it. When that is verified the app opens `next` and the rendered steps carry on. The server refuses the later steps until that capture session has a result. **Asked of the server draft:** `capture` on the document step for an app session, and `idv_session` picking up the capture session's result the way `link_sent` does for the hybrid flow.

### The session

The app is a browser in this respect and no other: the `_identity_idp_session` cookie the forms already use. It is held by the system's cookie store for the app (`NSHTTPCookieStorage` on iPhone, the platform cookie jar on Android), set by the server as `HttpOnly`. The app's JavaScript never reads it, stores it or sends it by hand; requests are made with credentials included and the system attaches it. Nothing about the session is written to the app's own storage. The only thing the app keeps on disk is still the attestation key identifier. The authenticity token comes from each page description and is posted back with the form.

Every post carries the attestation header, which is what stands in for reCAPTCHA on account creation and sign-in.

### No browser, for any step

An earlier draft of this section asked for a one-time link (`POST /api/internal/app_session/browser_link`) so that a step with its own script could open in a browser sheet, signed in. **That request is withdrawn.** The app has no web view, opens no browser sheet, and no address exists that signs a browser in to the app's session. Where the server has not described a step, the app says "Not in this version" and goes back.

The server draft now describes these steps ([fork PR #1](https://github.com/slavingia/identity-idp/pull/1) at `5df1559`; `app/services/native_app_page.rb`, `spec/requests/native_app_journey_spec.rb`). The app, the mock and the tests follow the draft as built; where this repo's earlier shapes differed, the draft's won. The mock plays what the draft returns. None of it has run against a deployed Login.gov server, and no passkey has been made on a phone.

| Step | In the app | As the server draft describes it |
| --- | --- | --- |
| Face or touch unlock, set-up (`/webauthn_setup`) and sign-in (`/login/two_factor/webauthn`) | The system's passkey sheet, started by the page's main button | `webauthn` on the description, below |
| The document step | The app's own wallet or chip screen. When done the app opens `capture.next` (`/verify/link_sent`) and presses that page's one button for the person, once; if the result is not there yet the page comes back with its alert and the button | `capture: {session, next}`; `link_sent`'s Continue form picks the result up |
| In person | Post Office search and choice, the ID and address in one form (date of birth as three number fields), then the barcode page; the account leads back to it | `GET /verify/in_person/usps_locations` (app requests only) with one `lookup` field; search at `POST /verify/in_person/location/search` taking `{address: "street, city, ST ZIP"}` on one line, answering `{results, message}` (an unparseable line answers no results and the hint as `message`); the choice to `PUT /verify/in_person/location` as an opaque JSON string; `barcode` block and `data.in_person` on `ready_to_verify`. Not `/api/usps_locations`, which is the public sessionless endpoint with another shape |
| Verify by mail | Asking for the letter, "letter sent", and the code typed in the app | `idv_request_letter`, `idv_letter_sent`, `idv_enter_letter_code`; `data.pending` |
| Sign-in methods | The list, a Manage link per method to its own page, whose Delete button is never the filled one | `methods`, with `data.authenticators`; each method's own described page with a `delete` form, `primary: false` |
| Delete account | The password, then signed out | `delete_account` |
| Authentication app key | The key as text, and a link that opens the person's authentication app | An `otpauth://` link, `external: true`; `data.totp_secret` |
| PIV/CAC | Not offered | Left out of every description (`NOT_OFFERED_PATH`); the sign-in description carries "PIV or CAC? Sign in on the website." The app adds no line of its own |
| Document capture with a camera, Socure's hosted page | Not offered. The app's own document step replaces it | `script: true` |
| reCAPTCHA and ThreatMetrix | Not run. Attestation in their place | `native_app_attestation_satisfies_recaptcha` |

#### Pages the draft's spec lists as not describable, and why the app never needs them

`spec/requests/native_app_describable_pages_spec.rb` walks every route and lists three kinds of page it cannot describe. The app reaches none of them:

- **The PIV/CAC pages** (`/login/piv_cac`, `/piv_cac`, their error pages). No description links to them and the second-step choices leave PIV/CAC out, so the app has no way in.
- **`/verify/document_capture`.** The document step carries `capture`, and the app does that step itself and goes to `capture.next`; it never follows the page's own button to the camera page.
- **`/verify/socure/document_capture_errors`.** Reached only from Socure's capture, which the app does not start.

If one were ever returned, the app shows "Not in this version" and opens nothing.

#### What was open with the server draft, and how it was settled

Five things were found while bringing the app in line. The draft fixed the first four at `5df1559`, and the app's workarounds are gone.

1. **Sign out.** Every signed-in description now ends with a form `id: "sign_out"` (`DELETE /logout`, one button, `primary: false`). The app draws that form's button at the top of the page and nowhere else, and no longer knows `/logout` itself. A described form whose `method` is not `get` or `post` and that has no `_method` field is posted with `_method` set to its method.
2. **The account's navigation.** Links in the navigation beside an account page are appended to `links`, so `/account` leads to sign-in methods and deletion.
3. **"Manage".** A link keeps `text` and gains `label` where the page has an accessible name ("Manage: Authentication app"). Where a label names a row of a `facts` block on the same page, the app draws the row itself as the link, with a chevron and the label as its accessibility label, and does not draw the link again. A labelled link that names no row is drawn as a link showing its label.
4. **Date parts.** Month, day and year fields carry `mask` `month`, `day` or `year`; `date` means a whole date. The app takes two, two and four digits.
5. **`user_verification: "discouraged"`** is the website's own setting. The app passes it to the system as given; an iPhone passkey verifies the person regardless.

Still the app's own limits: `platform: false` (a security key) is not built, and the app says to add one on the website; `algorithms` must include ES256 (`-7`); `timeout` has no equivalent in the system request and is not used.

#### A conversation after sign-in (a request; nothing here exists on the server)

After signing in, the app shows one full-screen conversation instead of an account page, when the server offers one. The app holds no answers of its own, calls no model and names no vendor: every turn comes from the configured server, and where the server offers none the app shows the account page as before. `idp-mock` plays this so the browser checks can run; every answer it gives is written into the mock and says so on screen.

The contract is the page description, with three additions:

| Addition | What the app does with it |
| --- | --- |
| `data.chat.path` on any signed-in description | When the person lands on the `account` screen after signing in or finishing a step, the app opens this path instead. A link the person chose from the conversation's menu (Profile) still shows the account page |
| A description with `screen: "chat"` and `data.turns` | Drawn as the conversation. A turn is `{ id, from, text, actions }`; `from` is `assistant`, `person` or `notice` (a line saying what happened, such as "Your identity is verified."); `actions` are links, each to a described page or to a step the app captures itself. Anything else in `from` is dropped |
| The description's own `forms` and `links` | The one form with a single shown field is the composer: the app posts what was typed in that field, by the name the server gave. `links` (Profile, Memory) and the `sign_out` form are the only chrome, behind one button |

Memory is a described page like any other (`/app/chat/memory` in the mock): a list of what is kept, a `delete` form for each item, one form to forget everything and one to turn memory off or on. The app stores none of it.

The app keeps one continuing conversation, which is whatever the server returns; there is no history list or "new chat" in the app.

Memory is drawn from two general rules, not from knowing the page. A form whose one button names a fact row (`Forget: <the row's value>`) is folded into that row as a small button carrying the rest of the label. A button on a form with method `delete`, or a submit marked `destructive: true` (a new key; the mock sets it on "Forget everything" and on "Delete account"), is drawn as a destructive button and never as the filled primary one.

##### Acting for the person at an agency

Login.gov's [Rules of Use](https://www.login.gov/policy/rules-of-use/) say a person may authorize America.gov to act on their behalf with a participating agency application ("for example, to submit an application or check its status"), separately for each application and each set of actions, only while signed in and using it, and may review and withdraw that in their Login.gov account; and that this is separate from consenting to share information with the agency. The conversation follows those rules. Read on December 17, 2026. Nobody at Login.gov, GSA, America.gov or any agency has seen or agreed to what follows; how the real service passes an authorization to an agency is not published, so the token below is this prototype's guess from standards.

What the person sees is three described pages, none of them new to the app:

| Step | Description | Rule it keeps |
| --- | --- | --- |
| The assistant can do something at an agency | A turn with one action, a link to the consent page (`/app/connect` in the mock) | The assistant never acts first and asks after. The agency hears nothing yet |
| Consent | `screen: "other"`, a heading naming who would act, fact rows for each action (`America.gov can`), each thing the agency gets (`<agency> gets`) and how long (`Until`), and two forms: Connect and Not now | One application and one set of actions per question. A second set at the same application is asked for separately. Not now shares nothing and leaves a `notice` turn saying so |
| Connections | A link on the account page to `/account/connections`: a fact row per action, and a `delete` form per application | Review and withdraw in the account, not in the conversation. Removing stops the next request |

After Connect the server sends the person an email saying what they agreed to and where to remove it, adds a `notice` turn, makes the request and adds the agency's answer as an `assistant` turn. The app does none of this and learns only the turns.

Behind it (`idp-mock/delegated.mjs`, tests beside it):

- For each request the sign-in server makes one access token and gives it to the assistant. It is a signed JWT (ES256) inside a JWE (ECDH-ES, A256GCM) encrypted to the key the agency application registered. The assistant carries it and cannot read it; another application cannot either.
- Its claims: `iss`; `aud`, the one application; `sub`, the identifier that application already knows the person by; `act.sub`, the assistant acting ([RFC 8693](https://www.rfc-editor.org/rfc/rfc8693#section-4.1)); `authorization_details`, the one action ([RFC 9396](https://www.rfc-editor.org/rfc/rfc9396)); `identity_verified`; `exp` two minutes after `iat`; `jti`.
- The application checks the signature, issuer, audience, expiry, that an actor is named, that the action asked for is the one in the token, and that it has not seen the `jti`. So it learns two things a direct sign-in does not tell it: that an assistant is acting, and for what.
- A token is refused unless the person is signed in now, has agreed to that action there, and is verified when the application requires it. An unverified person is offered Verify, not consent.
- The assistant keeps no token: each is made for one request and used once. Withdrawing stops new tokens at once; one already issued runs out within two minutes.
- The mock's one application is invented ("Example Benefits Office") and says "a mock agency" in every turn. With `MOCK_FIXTURES=1`, `/mock/outbox` shows the email, what the agency was asked and the audit trail, for the tests.

Open questions: whether the acting party is carried in `act` or some other way; whether one token may cover several actions; how an application registers an encryption key and its list of actions; what an application is told when a person withdraws; and whether the app's own conversation is America.gov's assistant or only hands off to it. The mock names America.gov as the acting party because the Rules of Use name no other.

##### Messages from agencies: one thread each, beside the assistant

An agency's message is not a turn, and it is not shown in the assistant's conversation (Sahil, 2026-12-16: "a thread like a persistent chat with each agency"). It is sealed to this phone's key and signed by the agency ([the notification design](../notifications/messages.md)), so the sign-in server cannot read it and does not carry it. Each agency that has written to the person has its own thread, and the app has two sources that never mix:

| Source | Comes from | Drawn as |
| --- | --- | --- |
| The assistant's conversation | The sign-in server's `chat` description | The unnamed home: the assistant's bubbles captioned "Assistant", the person's own, one-line updates |
| One thread per agency | The notification service, fetched by the phone with its own device token | A thread headed with the agency's name and one line at the top: "Every message here is signed by <agency> and was checked on this phone." It never contains an assistant turn |

Moving between them: when at least one agency thread exists, a second round button appears at the top left of the conversation. It opens a list with Assistant first and then each agency with its last line and a dot when something is unread. There is still no tab bar and no title on the home. The agency's row, the thread's header and the "sent you a message" line show the agency's seal beside its name (Sahil, 2026-12-16). The app holds seals for a fixed few senders (`SenderSeal` in `expo/src/login/marks.tsx`; sources in [the ledger](../../.github/pr/verify/SOURCES.md)) and draws an initial for any other. A seal is tied to a verified sender: the only thing the app can draw one from is a message that opened and whose signature checked against that agency's key in the directory. A message that fails makes no thread, no row and no seal, and a test holds that. The name always comes from the directory, never from the message. A seal here says who signed the message; it does not say the agency has agreed to, built or endorsed the app.

When a message arrives while the person is in the assistant's conversation, the app itself adds one line at the end, "<agency> sent you a message.", with a button that opens the thread. The line is drawn by the phone from the directory name only. Nothing from the sealed message, and not the fact that one arrived, goes to the sign-in server or into the turns it supplies; the assistant is not shown agency messages and never speaks as an agency.

What the server adds for this is one key on the `chat` description: `data.messages = { service, account }`. `service` is the notification service's address (https only; the app refuses anything else outside the local test switch). `account` is what the phone presents to that service to enrol. In the mock it is the demo service's invented account name. For real it would have to be a short-lived, single-use token the sign-in server issues and the notification service checks, so that only a signed-in person can enrol a phone for their account; that token does not exist in any draft and is an open question below. So the sign-in server knows that the person's phone was offered the service; it does not know which agencies have threads, or that any message exists.

What the app does (`expo/src/login/messages.ts`, which uses only `expo/src/notify/envelope.ts` and none of the concept's store or its list of agencies):

- It makes a key pair and a signing key in memory, enrols, and reads the agencies' names, keys and sites from the service's directory. No agency name is in the app.
- For each waiting message it checks the agency's signature and opens the envelope with the phone's key. A message that fails either is not shown anywhere; the app says only "A message could not be checked, so it is not shown."
- A link in a message is shown as its words and its address, never opened, and only when it is on one of that agency's own sites; otherwise it is removed and the message says so.
- Replies are bot-like where the agency made them so: choices the agency put in its message appear as quick-reply buttons above the composer, and the composer in that thread writes to that agency ("Reply to <agency>, sealed"). A reply is sealed to the agency's key, signed by the phone, and sent to the notification service, not the sign-in server. A closed conversation has no composer and says it is closed.
- On sign-out the phone unenrols and drops the keys and the messages.

Persistence, stated plainly. The phone keeps its two message keys, its device token and its read marks (not messages) so that a thread is there again after signing out and in: `mailkeys.web.ts` keeps them in the browser harness's session storage; the phone build's `mailkeys.ts` keeps them in the Keychain (below). Messages are fetched and opened again each time and are never stored by the app. Sign-out drops the opened messages from memory and keeps the keys; signing in as someone else unenrols the old keys. What comes back: a group conversation comes back whole, because every message in it is sealed to the person's phone as well as the agencies. A one-agency thread comes back for as long as the service still holds its envelopes (the app now acknowledges them as delivered, not opened, so they stay until they expire, seven days by default), and the person's own replies in it come back as a line saying the words went to the agency and are not kept on the phone, because a reply there is sealed only to the agency.

##### Cryptography and keys on a phone

The envelope (`expo/src/notify/envelope.ts`) no longer calls Web Crypto itself. It is written on a small set of primitives (`crypt.types.ts`): random bytes, SHA-256, P-256 key agreement, an ephemeral agreement, ECDSA sign and verify, HKDF-SHA-256, AES-256-GCM lock and unlock, and a key store. The browser and the tests use Web Crypto (`crypt.ts`). A phone build uses the local native module (`crypt.native.ts`, `modules/login-device/ios/Mail.swift`, CryptoKit and the Security framework, no third-party library). The Android side is written in `Mail.kt` with the platform's own `java.security` and Android Keystore and **has never been compiled**. The Swift file has been compiled and run on its own on a Mac (`expo/scripts/mail-swift-test.sh`, 13 checks against the vectors, all pass, and a Keychain round trip); it has **not** run inside an app, on a simulator or on a phone, and on a Mac the Keychain is the login keychain, where the accessibility class does not mean what it means on iOS.

The three implementations are held together by test vectors, `expo/src/notify/vectors.json`, made by the Node service (`node notify/vectors.mjs`): a sealed envelope with its recipient key, ephemeral key, salt and nonce fixed, a signed note with its canonical form and digest, and a sealed file. `notify/vectors.test.mjs` (Node), `vectors.test.ts` (the app's envelope on Web Crypto) the Swift check above, and the phone's self-test (`selftest.ts`, run by launching a local-testing build with `-mailSelfTest 1`, which writes `mail-self-test.json` to the app's documents; run once on an iPhone simulator on 2026-12-16, 16 passed and 0 failed) each check that the same inputs give the same bytes, that the service's envelope opens to the same words, and that a changed envelope, context, signer, note or file is refused. Signatures are checked by verifying, not by comparing bytes: ECDSA signatures differ each time. The keys in the vectors were made for that file and protect nothing.

Where the phone's keys are, exactly:

- Two P-256 private keys, one for opening and one for signing, as generic-password items in the iOS Keychain under the service `login.mail`, with `kSecAttrAccessibleWhenUnlockedThisDeviceOnly` and not synchronizable. They are readable only while the phone is unlocked, are not in iCloud Keychain and do not move to a new phone in a backup or transfer. They never enter JavaScript: the private half is read inside the native module for one agreement or one signature. JavaScript does see the per-message content key and the opened words, as it must to draw them.
- They are **not** gated by Face ID for each use: the app opens messages while a thread is on screen, and a prompt per message would be unusable. The face check is at the door instead (opening the app from a notification). They are also not Secure Enclave keys. The Enclave can do both operations and that would be stronger; it is not done because a simulator, where this was meant to be checked, has none. That is an open choice, not a finding.
- The device token and read marks are a third item in the same Keychain service with the same class. Nothing about messages is in JavaScript storage on a phone. (The browser harness still uses session storage and says so.)
- Android as written: both keys in Android Keystore (agreement needs Android 12 or later), unlocked-device required, the token and marks encrypted under a Keystore AES key in app-private preferences.

A new phone has new keys. What that means, without softening it: group conversations show that earlier messages exist and cannot open them; one-agency messages sealed to the old phone cannot be opened either; the old phone's enrolment stays at the service until the person signs in as someone else on it or it is removed. Nothing recovers history, and no key is escrowed. Whether history should be recoverable (and who would hold what) is an open question, with key rotation.

##### Arriving

The first conversation page of a signed-in session is shown through a door, and the door is the page the person was looking at when sign-in or account creation finished (the password, the second step, the backup codes, whichever it was). That page stays mounted as a single leaf hinged on its left edge. It swings open away from the person as they step through: the leaf grows by 22% about its latch side, so it passes out of view on the left at about 81 degrees, still moving, 446 ms after it started, while the conversation behind it comes forward from 80% of its size on a spring, reaches full size as the leaf goes, passes it by 1.4% and is at rest at 620 ms. It is one move on one linear clock (`hinge.ts`); the curves, the measurements and the versions that were rejected are in [the door's notes](../../.github/pr/chat/door/NOTES.md). The door does not start until the conversation is laid out and has had two frames to paint (300 ms at most), and on a phone not until the keyboard has nearly gone. There is no cut and no wordmark in between; the account page the server sends between the last step and the conversation is passed through without being drawn, unless the conversation cannot be fetched. It plays once per sign-in or account creation, not on returning from Profile or Memory, and not after the website hand-off. Until the move has ended, the conversation takes no touch, is hidden from screen readers, the composer takes no focus and the app starts no request. The leaf is the page exactly as it last looked: the pressed button is still in its dimmed waiting state on the door's first frame and returns to full over the next 120 ms. The conversation's denim does not move; only what stands on it comes forward. With Reduce Motion it is a 180 ms cross-fade with no swing. It has run in the browser build, where every frame was looked at and frame times were measured with the processor slowed four and six times, and on an iPhone simulator with the new JavaScript put into the test build that was already installed, not a new native build: started by a launch argument from a signed-in page, with and without the keyboard up, it showed a new frame every 16.7 ms for the whole move. A tap through a real sign-in has not been seen on the simulator, and nothing has run on a phone or on Android.

##### Several agencies in one conversation

[The design is in the notification docs](../notifications/messages.md#conversations-with-more-than-one-agency). In the app:

- A thread's header is a button naming who is in it. It opens a panel: "In this conversation", then "Add an agency" with the other agencies in the directory. Choosing one shows exactly what it will be able to read before anything happens, and for a group lists earlier messages with a tick box each, none ticked.
- A group thread shows every member's seal in its header and a line "In this conversation: you, IRS and Utah DWS. Each message is signed by its sender and was checked on this phone." Every message carries its sender's seal, name and "Signature checked"; a message that fails is replaced by one line. Membership changes are plain lines.
- A signed statement is a card of its fields. A held one says "Only you can read this so far." and has "Send to <agency>". A file is a card with Open.
- Quick replies are the last agency message's own choices; "Attach a file" is offered where the build can pick one (the browser harness).
- A group is its own row in the list, with its members' seals.

The sign-in server knows none of this: not that a group exists, who is in it, or that a statement moved.

##### From a notification to the thread

Built behind two build settings, `NOTIFY_NATIVE=1` and `EXPO_PUBLIC_NOTIFY_NATIVE=1`; without them the production build links none of it. With them the build keeps `expo-notifications`, `expo-local-authentication`, `expo-sharing` and `expo-document-picker` (all Expo's own, no vendor SDK) and adds the Face ID usage string.

- **The lock-screen line** is the service's, as before: the agency's name and its template's title, or "Login.gov" and "You have a new message" when the person has names off. A message in a conversation with several agencies has one fixed line, "<agency>: Wrote in a conversation with you" (`ROOM_LINE` in `notify/directory.mjs`), only for messages from an agency and only to a phone the message is sealed to. The push carries that line, a category and an id. It does not carry the agency's identifier or the conversation's: a test holds the payload to those three fields.
- **Tapping it**: the app reads the id, finds the thread it belongs to once messages have loaded (`locate` in `messages.ts`), asks the system for Face ID, Touch ID or the passcode (`faceCheck` in `push.ts`), and opens that thread, not the assistant. If the check fails or is cancelled the app stays on the assistant. A phone with no passcode at all has nothing to check and opens the thread. A person who is signed out signs in first; the thread opens after.
- **Switches** are in the account menu under Profile and Memory, one per agency the person has heard from, kept by the notification service (`PUT /v1/device/preferences`), not the sign-in server. They are in the menu and not on the Profile page because that page is the sign-in server's description. Security alerts have no switch: the service refuses to mute them. A switched-off agency's messages still arrive in its thread.
- **Delivery to a real phone has not run.** It needs an Apple push key, the push entitlement and a signed build; none exists and none was made. The build deliberately leaves the `aps-environment` entitlement out. On a build made for local testing the app registers the placeholder token `simulator`, and the service started with `NOTIFY_APNS_DROP=<folder>` writes each payload it would send to Apple as a file, for `xcrun simctl push <device> <bundle id> <file>`.
- **A notification is never the only route.** A person without the app, with notifications off, or with a phone that is off gets what they get today: the agency's letter, its site, its phone line. The service tells an agency `undelivered` with no reason so it falls back.

**What ran, exactly.** The service side is tested (`rooms.test.mjs`, `notify.test.mjs`), and the app's own client is tested against the HTTP service (`expo/src/login/rooms.test.ts`). On 2026-12-16 one Release build ran on an iPhone simulator, signed only with Xcode's local ad hoc identity (no team, no certificate, no profile, no push entitlement), against the mock and the local message service, driven by launch arguments because nothing here can tap the simulator. What was seen on it:

- The in-app self-test (`-mailSelfTest 1`): 16 passed, 0 failed, on iOS. That is CryptoKit against the shared vectors, plus keys made in the simulator's Keychain that seal, open and sign and are then forgotten. An unsigned build fails the Keychain check (the Keychain refuses an app with no application identifier), which is how the ad hoc signature came to be needed.
- Arriving signed in through the door, the conversation, the thread list with each agency's seal, and the IRS thread with "Every message here is signed by IRS and was checked on this phone", the check done by the native code.
- A group thread started on the simulator (`-loginLocalGroup utah-dws`): the IRS example sent a held statement and a file, the app passed both on (opened and sealed again natively), and the Utah DWS example read them, checked the signature and replied; its own `verify` run accepted the file and refused the copy with one byte changed.
- The face check: with Face ID enrolled on the simulator (`notifyutil -s com.apple.BiometricKit.enrollmentChanged 1`, then `-p` to post it) and `-loginLocalTapped room`, the system Face ID sheet came up over the conversation; posting `com.apple.BiometricKit_Sim.pearl.match` satisfied it and the app landed in that thread. No face was involved; the simulator was told a face matched.
- The largest Dynamic Type size (`xcrun simctl ui <device> content_size accessibility-extra-extra-extra-large`) on the thread list, a thread and the group thread: text grows to the app's 1.3 cap and nothing overlaps; long previews in the thread list end in an ellipsis. The composer's placeholder was not capped and grew out of step; it is capped now.
- Reduce Motion (`defaults write com.apple.Accessibility ReduceMotionEnabled` inside the simulator): the door does not swing and the conversation fades in. That was seen with the door before the present one; the present door's Reduce Motion path has run in the browser only.

What was **not** seen: a notification banner, and a tap on one. The simulator's permission alert cannot be answered from a script, so the local build asked for quiet ("provisional") permission instead (`-loginLocalQuiet 1`); the device registered, the service wrote its payloads to the drop folder, and `xcrun simctl push` accepted one, but quiet delivery shows no banner and nothing here can open Notification Center. `-loginLocalTapped` feeds the same handler a tapped notification feeds, and that path is what the face check above ran through. The document picker and the share sheet were not opened either. Nothing has run on a phone, and nothing on Android.

The build found three faults, fixed in the same commit: the Swift vector test was compiled into the pod and gave the app two `main` functions; the mock's fixture sign-in used one backup code and took the mock down on its second use; and the app asked for notification permission the moment the conversation appeared, where it now asks once an agency has written. The launch arguments are `-loginLocalRoute "/mock/session?to=/app/chat"` (signs in against the mock's fixture session, three times per mock start), `-loginLocalThread <agency or room>`, `-loginLocalMenu threads|people|account`, `-loginLocalGroup utah-dws`, `-loginLocalTapped <agency or room>`, `-loginLocalQuiet 1` and `-mailSelfTest 1`. They read nothing unless the build has `EXPO_PUBLIC_LOGIN_ALLOW_LOCAL=1`.

##### Files and declining

Attaching a file on a phone uses the system document picker, and opening one uses the system share sheet, both behind the same build settings; neither has run on a phone. An agency that is added to a conversation can decline: it posts a change it signs itself (`op: decline`), the service removes it, and the thread shows "<agency> declined to join this conversation." An agency cannot decline for another. What is still missing is a way to decline before being added, or to list which programs take part.


What the notification service never sees: the turns, and the words of any message or reply (it stores envelopes). Not built: push for these in the production profile (the phone asks every three seconds while the conversation is open, a test arrangement); reporting a message; per-agency switches; any real enrolment token.

A form described by a published schema would open from an action in the same way; that is not built here.

Open questions, none of them answered here:

1. Who answers: a person, a rules engine, a model, and which office is accountable for what it says.
2. What is logged, for how long, and whether a typed question is a federal record.
3. Whether a question from a signed-in person can be handled without being tied to their account.
4. What an assistant may never do. At the least: decide or predict eligibility, give legal advice, change an account without the person completing the described page themselves, or ask for a password or a one-time code in the conversation.
5. What may never be remembered. At the least: document numbers, Social Security numbers, face pictures, anything read from a chip, passwords and codes. Retention and records rules for memory are open.
6. How a person tells an assistant's turn from an agency's message and from a notice the server wrote about their own account. The app's answer is above; it has not been tested with people.
7. The enrolment token in `data.messages.account`: who issues it, how long it lives, and how the notification service checks it without learning more about the account than a pairwise identifier.
8. Whether earlier agency messages should be readable again after signing in on a new phone, which would mean the service keeps envelopes re-sealed to each phone, or an agency resends.

#### `webauthn` on a description

```
"webauthn": { "kind": "create",                      or "get"
              "rp_id": "secure.login.gov",
              "challenge": "<base64url>",
              "user": { "id": "<base64url>", "name": "ana.lima@example.com" },     create only
              "exclude": ["<base64url credential id>"],                              create only
              "platform": true, "algorithms": [-7, -35, ...],                        create only
              "allow": ["<base64url credential id>"],                                get only
              "user_verification": "discouraged", "timeout": 800000,
              "form": 0, "encoding": "base64",
              "fields": { "credential_id": "webauthn_id", "attestation_object": "attestation_object", "client_data_json": "client_data_json",
                          "authenticator_data_flags": "authenticator_data_value", "transports": "transports" } }
```

Pressing the page's main button runs the system request with those options, then posts form number `form` with each result under the field name the server gave in `fields`, in standard base64 (`encoding`; any other value and the app refuses). On create that is the credential id, the attestation object, the client data, the flags byte read out of the attestation object's authenticator data as a decimal string, and the transports (`internal,hybrid` for a platform passkey on iPhone). On get it is the credential id, authenticator data, client data and signature. `exclude` goes to the system request (iOS 17.4 and later) and `user_verification` as given. The app holds no field name of its own.

**The origin.** The system, not the app, writes the client data. The server draft's reading is that an iPhone app's passkey carries the web origin `https://<rp id>`, tied to the app's associated domains, so the server's verification needs no change for iPhone. Its source is Apple Developer Forums threads, not reference documentation, and **it is still to be read off a real registration.** Android's Credential Manager documentation describes an `android:apk-key-hash:` origin for apps, which the server would have to accept; that is unbuilt on both sides.

**Swift.** `Passkey.swift` takes the exclusions and the verification preference as of this commit. That change compiled in the 2026-12-16 simulator build and **has not been exercised**: no passkey was made or used on it.

### Adding a passkey when the app is signed in

With `webauthn` on the description this needs nothing separate: the sign-in methods page links to `/webauthn_setup?platform=true`, and the passkey is added to the signed-in account by the same form the website posts (the draft's journey spec does exactly this). The hand-off's passkey endpoint in [fork PR #4](https://github.com/slavingia/identity-idp/pull/4) stays as it is for the hand-off door only.

### Rules of use and privacy: the two links that would leave the app

The rules of use and the privacy statement live on `www.login.gov`, outside the identity server's codebase, so the server draft marks those links `external`. Opening them would break the rule that the app opens no browser.

**What the production build does today:** it does not open them. An external `http(s)` link is drawn as its words with its address under it as selectable text ("Rules of Use", `www.login.gov/policy/rules-of-use/`). The person can read the address and visit it themselves. That is honest and poor: a person is asked to agree to rules the app does not show.

**Asked of Login.gov, the smallest thing that fixes it:** the site publishes those two documents as plain text or JSON at stable addresses (for example `https://www.login.gov/policy/rules-of-use.json`: a title and an ordered list of headings and paragraphs), or the identity server returns them as ordinary descriptions. The app fetches and draws them with the renderer it already has. No web view either way.

**In this repo's mock, `/app/documents/rules-of-use` and `/app/documents/privacy` are that proposal, with mock text. They are not something the server draft built**, and the mock's sign-up and agreement pages link to `www.login.gov` as the draft does, not to them.

### PIV/CAC: what a phone app could do, and why it is not offered

Login.gov's PIV/CAC sign-in sends the browser to a separate service that asks for a client certificate in the TLS handshake (`/login/present_piv_cac`, `piv_cac_service_url`). What an iPhone app has, from Apple's documentation:

- CryptoTokenKit's `TKSmartCardSlotManager` and `TKSmartCard` exist on iOS, for cards in a reader the system exposes as a slot.
- `TKSmartCardSlotManager.createNFCSlot(message:completion:)` and `TKSmartCardSlotNFCSession` are documented from iOS 26: a card held to the phone, with the system's sheet.

So a native path may exist: the app would send APDUs to the card's PIV application, have the card sign a server challenge with the PIV authentication key after the PIN, and post the certificate and signature. It is **designed here and not built**, for reasons the app cannot settle alone: the server would need a challenge-and-signature endpoint in place of the client-certificate handshake (and its certificate path validation and revocation checks moved behind it); whether a given PIV or CAC allows the authentication key over the contactless interface at all is a card-policy question to be checked against the PIV standard and with the issuing agencies; and none of it can be tried without real cards. Until then the app does not offer the method, and the server's sign-in description says so in one line. People whose only method is PIV/CAC sign in on the website.

### Autofill, codes and the keyboard

From the description alone, no per-step code: `autocomplete` picks the system content type (`one-time-code` brings the code from Messages above the keyboard; `current-password` and `new-password` bring the password manager and a suggested strong password, which need the `webcredentials:` associated domain; address and name parts autofill), `mask` and `input_mode` pick the keyboard and the formatting, and the system's own paste and "Scan Text" work in every field. A hint longer than a few words is shown as text over the field, not as a placeholder.

### Detecting a wallet ID

The design rule is that the app cannot know what is in the wallet: always offer the choice, never depend on knowing. What the platforms allow: on iPhone, an app with Apple's entitlement can ask whether a request for a given document could be fulfilled (`PKIdentityAuthorizationController.canRequestDocument(_:)`), which is what the app uses to hide the button as Apple's guidelines require; it says yes or no and nothing about the person or the ID. Google's Digital Credentials documentation says the API cannot tell whether a wallet or a credential is present, and to always show an entry point.

## The earlier forms client, and what the sandbox said

The first version of sign-in inside the app (`expo/src/login/server.ts`, `later/steps.ts`, `credential.ts`, the screens in `expo/src/login/later/`) knew each form by its field names and could read the pages' HTML. It is tested against the mock and is not in the production build; the renderer above replaced it. The app does what a browser does: it fetches the page, keeps the `_identity_idp_session` cookie, takes the authenticity token, posts the same form and follows the redirect.

### What was tried against the public sandbox

One hand-paced session against `idp.int.identitysandbox.gov` on 2026-12-15: five page loads and two form posts, from a script with an honest client string (`login-app-concept-test/0.1`), behind CloudFront.

| Step | Result |
| --- | --- |
| `GET /` | 200. The sign-in form, an authenticity token and the session cookie. No reCAPTCHA field on this form. |
| `POST /` with an address that has no account | 200. The ordinary “The email or password you’ve entered is wrong” page. The edge and the app treated the client like a browser. |
| `GET /sign_up/enter_email` | 200. The form carries a hidden `user[recaptcha_token]`. |
| `POST /sign_up/enter_email` without a reCAPTCHA token | 302 to `/sign_in_security_check_failed` (“We don’t recognize the device or browser you’re signing in from”). No account was created. |

That path was stopped there. No account exists, so nothing past the password step has run against a real server. Everything else in the app is tested against `idp-mock/rails.mjs`, which serves the same routes, field names, token and cookie behaviour taken from the source, with markup that is the mock’s own.

### The list

1. **Let the app through the edge.** The rules in front of the application are not in the repository, so this list cannot say what they are. The sandbox accepted a sign-in post from a non-browser client; production may not.
2. **Something in place of reCAPTCHA.** Account creation checks a reCAPTCHA token (`app/controllers/sign_up/registrations_controller.rb`, `lib/feature_management.rb` `account_creation_recaptcha_enabled?`). Sign-in does too when its threshold is above zero, except from a device the account has used before (`app/controllers/users/sessions_controller.rb`, `app/forms/sign_in_recaptcha_form.rb`). Adding a phone has its own check (`app/controllers/users/phone_setup_controller.rb`). A native app has no reCAPTCHA script to run. The app offers device attestation instead (below). This is the one change without which a person cannot create an account in the app.
3. **Device profiling needs no change.** The page where a person picks sign-in methods loads a ThreatMetrix profile (`app/views/users/two_factor_authentication_setup/index.html.erb`, `app/controllers/users/webauthn_setup_controller.rb`, `app/controllers/concerns/mfa_setup_concern.rb`). The app loads no scripts, so that session has no profiling result, and account creation only blocks on a result that was rejected. reCAPTCHA is the blocker, which is what the sandbox showed.
4. **Check the attestation header.** Where: a `before_action` in `ApplicationController`, or Rack middleware ahead of `Rack::Attack` (`config/initializers/rack_attack.rb`), with the result read by `RecaptchaConcern` and the ThreatMetrix concern as an alternative to their own signal. Format below.
5. **Throttles count by address.** `config/initializers/rack_attack.rb` throttles by IP and by email and IP. Phones on a carrier share addresses. A verified attestation key is a better thing to count.
6. **A place to send a passport chip read.** See the hand-off above.
7. **A link that opens the app.** Account creation ends with a link in an email (`/sign_up/email/confirm?confirmation_token=`). For that link to open the app, the Login.gov domain has to serve `/.well-known/apple-app-site-association` and `/.well-known/assetlinks.json`; `config/routes.rb` has neither. Until then the person pastes the link into the app, which works but is not good.
8. **The same association files, for passkeys.** A passkey made by the phone’s own passkey manager needs them too, and `WebauthnSetupForm#valid_attestation_response?` and `WebauthnVerificationForm#original_origin` (`app/forms/`) accept one origin, the web one, so an Android passkey’s `android:apk-key-hash:` origin would be refused. The app does not need this for its own key (below), only if Login.gov wants synced passkeys in the app as well.
9. **Answers a program can read.** The app reads HTML that is not a contract. Sign-in, the code steps and the passkey step are plain forms with stable field names and are safe to drive this way. Lists and settings (the account page, the sign-in methods page) are not: the app has to find things in markup that changes with a redesign, and two layouts already exist side by side in `app/views/devise/sessions/new.html.erb`. Either answer JSON from the same actions (shape below), or run contract tests in identity-idp’s CI that fail when a field name, a form action or one of the hooks listed below changes.

### What the forms client depends on

| Screen | Request | Depends on |
| --- | --- | --- |
| Sign in | `GET /`, `POST /` | `user[email]`, `user[password]`, `authenticity_token`, `platform_authenticator_available` |
| Authentication app code | `POST /login/two_factor/authenticator` | `code`, `remember_device` |
| Text message code | `GET /otp/send`, `POST /login/two_factor/sms` | `code` |
| Backup code | `POST /login/two_factor/backup_code` | `backup_code_verification_form[backup_code]` |
| This phone’s key | `PATCH /login/two_factor/webauthn` | `data-user-challenge`, `data-credentials` on `lg-webauthn-verify-button`; `credential_id`, `authenticator_data`, `client_data_json`, `signature`, `platform` |
| Another method | `POST /login/two_factor/options` | `two_factor_options_form[selection]` |
| Create an account | `POST /sign_up/enter_email` | `user[email]`, `user[terms_accepted]`, `user[recaptcha_token]` |
| Confirm the email | `GET /sign_up/email/confirm` | `confirmation_token` |
| Create a password | `POST /sign_up/create_password` | `password_form[password]`, `password_form[password_confirmation]`, `confirmation_token` |
| Choose sign-in methods | `PATCH /authentication_methods_setup` | `two_factor_options_form[selection][]` |
| Add this phone’s key | `GET /webauthn_setup?platform=true`, `PATCH /webauthn_setup` | `#user_challenge`, `#user_id`, `#exclude_credentials`; `attestation_object`, `client_data_json`, `authenticator_data_value`, `transports`, `platform_authenticator` |
| Add an authentication app | `PATCH /authenticator_setup` | `code#qr-code`, `code`, `name` |
| Backup codes | `/backup_code_setup`, `PATCH /backup_code_continue` | the codes in `<code>` elements |
| Account | `GET /account`, `GET /account/two_factor_authentication` | `lg-manageable-authenticator` with `api-url`, `configuration-name`, `unique-id`; links under `/manage/` |
| Remove this phone’s key | `DELETE /api/internal/two_factor_authentication/webauthn/:id` | JSON already |
| Is the session alive | `GET /api/internal/sessions` | JSON already |
| Sign out | `DELETE /logout` | `_method=delete` |

A page the app does not know is shown as “Continue in a browser” with the address, never guessed at.

### The key that stays on the phone

The app registers a WebAuthn credential through the existing `/webauthn_setup` form, as a platform authenticator (`platform_authenticator=true`, `transports=internal`). The private key is made in the Secure Enclave or StrongBox, cannot be exported, and needs a face or fingerprint for each signature. The app builds the WebAuthn messages itself instead of asking the phone’s passkey manager, so the key is never synced: the backup-eligible and backed-up flags are 0, which `WebauthnSetupForm#process_authenticator_data_value` already records. The server needs no change to accept it. Three caveats:

- An app that builds its own WebAuthn messages writes the web origin itself, so the server’s origin check proves nothing about this credential. Without a verified attestation header (next), the server should not trust it more than any other client-asserted platform authenticator.
- The `webauthn` gem verifies `android-key` against one bundled Google root. A phone whose attestation chains to a newer Google root would fail setup until the gem or its configuration carries that root.
- The server refuses a second platform authenticator during account creation, so a person who already added face or touch unlock in a browser adds this phone from the account page afterwards.

- iPhone: attestation format `none`; the app’s genuineness travels in the header below.
- Android: attestation format `android-key`, which the `webauthn` gem verifies (see the caveat above).

## The attestation header

Sent with the chip read, and in the later step on every request that changes something, when the server offers a challenge.

```
GET /api/internal/app_attestation/challenge?platform=ios&key_id=<base64>
-> 200 { "challenge": "<base64url, 32 bytes>", "expires_in": 300 }      also sets X-CSRF-Token
```

A 404 means the server does not do this, and the app sends no header. The challenge is held in the session, works once, and `iat` has to be within five minutes. The app asks for a new one before every request it signs.

The app sends `attestation` the first time, when it has no key, and only `assertion` after that. `platform` and `key_id` on the query are optional and the draft ignores them; the mock in this repo answers them with `"enrolled": true` or `false`, and the app uses that when it is there. The app’s fetch follows redirects, and a redirected request repeats its headers, so a server should read the header on the request that changes something and ignore it on the `GET` that follows.

```
X-Login-App-Attestation: v1.<base64url of the JSON below>

{
  "platform": "ios" | "android",
  "key_id": "<base64>",
  "client_data": "<base64url of the exact bytes that were signed>",
  "assertion": "<base64>",
  "attestation": "<base64>" | ["<base64 DER certificate>", ...]
}
```

`client_data` is UTF-8 JSON, verified as bytes and never re-serialized:

```
{ "challenge": "<from the endpoint>", "method": "POST", "path": "/sign_up/enter_email", "body_sha256": "<hex>", "iat": 1797377003 }
```

- iPhone. `key_id` is the App Attest key identifier. `attestation` is the App Attest attestation object, made with `clientDataHash = SHA-256(client_data)`, sent once per challenge until the server has the key. `assertion` is the App Attest assertion over the same hash. The server checks them as Apple’s “Validating apps that connect to your server” describes: the certificate chain to Apple’s App Attest root, the nonce extension, the key identifier, the app identifier hash, the counter.
- Android. The key is an EC P-256 key in StrongBox or the TEE made with `attestationChallenge = SHA-256(client_data)` of the enrolling request. `attestation` is its certificate chain. `key_id` is the base64 SHA-256 of the leaf certificate’s SubjectPublicKeyInfo DER. `assertion` is an ECDSA SHA-256 signature, DER, over the `client_data` bytes. The server checks the chain to Google’s hardware attestation roots, the challenge, the security level, the verified boot state and the package name and signing digest in the key description.

The server answers the request itself with `X-Login-App-Attestation-Result: verified` or `rejected`. A request with no header gets no result header. A client that follows redirects usually does not see the result; when the app does see `rejected`, it forgets its key and enrols again on the next request. `attest/` in this repo verifies both formats and is tested with chains made for the tests. It has never seen an attestation from a real phone.

### JSON from the same actions

The app sends `X-Login-App: 1`. Today’s server ignores it and answers HTML. A server that knows it can answer `application/json` from the same routes, with the same redirects:

```
{
  "v": 1,
  "screen": "sign_in" | "totp" | "sms" | "backup_code" | "webauthn" | "options" | "enter_email" | "verify_email"
          | "enter_password" | "methods_setup" | "totp_setup" | "backup_codes" | "webauthn_setup" | "second_method"
          | "completed" | "account" | "methods" | "blocked" | "other",
  "path": "/login/two_factor/authenticator",
  "csrf_token": "...",
  "heading": "Enter your one-time code",
  "alert": null,
  "errors": [],
  "forms": [ { "id": "", "action": "/login/two_factor/authenticator", "method": "post",
               "fields": [ { "name": "code", "type": "text", "value": "", "checked": false } ] } ],
  "data": {
    "user_challenge": [1, 2, 3],
    "credentials": [ { "id": "<base64>", "transports": ["internal"] } ],
    "totp_secret": "...", "backup_codes": ["..."],
    "authenticators": [ { "id": "7", "name": "This phone", "remove": "/api/internal/two_factor_authentication/webauthn/7" } ]
  }
}
```

`forms` lists the same fields the HTML form has, hidden ones with their values, so the app posts the same thing either way. `data` holds only what applies to the screen: the five keys above are what the draft sends. The app reads `user_id` and `exclude_credentials` from the form’s hidden fields, and does not depend on an email address or a verified flag in `data`; the mock sends `identity_verified` on its account page and the app shows it only when it is there.
