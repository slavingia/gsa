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

The app keeps the cookie and sends it back with the `POST`. Only the client that asked for a nonce can use it. The `200` may include `"portrait": true` to request data group 2 and a masked `account` for the welcome. The app asks about wallet presentations separately at `/api/verify/digital_id`.

The app then reads the chip, and sends:

```
POST /api/verify/passport_chip          Content-Type: application/json, X-Login-App: 1, X-Login-App-Attestation: v1.…, the cookie
{
  "document_capture_session_uuid": "<uuid>",
  "nonce": "<from the GET>",
  "sod": "<base64 EF.SOD, the document security object>",
  "data_groups": { "1": "<base64 DG1>", "14": "<base64 DG14>", "15": "<base64 DG15>" },
  "device": { "access": "PACE" | "BAC", "clone_checks": [ { "method": "Active Authentication" | "Chip Authentication" | "Chip Authentication mapping", "ok": true } ] },
  "active_authentication": { "signature": "<base64>" }     present when the chip has DG15
}
-> 200 { "verified": true }          may add "next": "selfie"
-> 422 { "verified": false, "error": "<code>" }
-> 404 / 410 / 429 as above
```

- `data_groups` holds only the groups the chip has among 1, 14 and 15, and `"2"` (the photo) only when the server asked with `portrait: true`.
- The answer carries no personal data and no address to go to. The app shows “Return to your browser” itself. The name and date of birth go into the `DocumentCaptureSession` result, where the browser’s signed-in session reads them as it does after a photo upload.
- `error` is one of `attestation`, `nonce`, `clone_check`, `active_authentication`, `data_group_hash`, `signature`, `untrusted`, `expired_certificate`, `revoked`, `mrz`, `expired_document`, `unsupported_document`, `data_group_missing`, `portrait_missing`, `malformed` or `chip_read_missing`, with additional codes below. The passport screen uses the headings in `chipRefusal` in `expo/src/login/words.ts` and falls back to “Passport scan rejected”. A missing attestation header is `422` with `attestation`.
- No authenticity token: the request does not act on an account session.

**Attestation.** The header is the one described further down, with one difference: `client_data.challenge` is the chip nonce itself, not a value from `/api/internal/app_attestation/challenge`. `client_data` also signs the method, the path and the SHA-256 of the exact JSON body, so it covers the evidence. This is the request where attestation matters most: the server can check the country’s signature itself, but only the phone can check that the chip is not a copy.

**From the passport readiness pass (16 December 2026).** The server side is drafted in [fork PR #2](https://github.com/slavingia/identity-idp/pull/2) at `ead7307` (its controller specs were written and had not been run under Rails when this was written). The app and the mock follow it. See [passport-readiness.md](passport-readiness.md).

- **A switch and a floor, on `GET` and `POST`.** The app sends `X-Login-App-Version` (digits and dots, up to four parts). Feature off: `503` `{ "error": "unavailable" }`. Below the minimum, or no readable version when a minimum is set: `426` `{ "error": "upgrade_required", "minimum_version": "1.4.0", "store_url": "…" }` (`store_url` may be absent; the app opens it only if it is on `apps.apple.com` or `play.google.com`). A successful `GET` also carries `"app": { "available": true, "minimum_version": "…" }`, which the app compares itself.
- **One phone per link.** The first `GET` for a capture session claims it for that client through the session cookie. Another client’s `GET`, or a `POST` from a client that did not claim: `409` `{ "error": "claimed" }`. The claiming client may `GET` again for a fresh nonce.
- **No redirects.** The app refuses a redirect on `/api/verify/…` and `/api/internal/app_attestation/challenge`. These routes must answer directly.
- **What the chip offers is read from the signed security object, not from the app.** Data group 15 in the hash list means Active Authentication is offered; data group 14 holding a Chip Authentication identifier means Chip Authentication is offered. A listed data group 14 or 15 must be sent (`data_group_missing`); the app always sends both when the chip has them. The app names a copy check in exactly three ways, the server’s `PassportChip::CopyChecks::METHODS`: `Active Authentication`, `Chip Authentication`, `Chip Authentication mapping`; any other name is ignored, and `ok` must be the JSON boolean `true`. **Active Authentication:** the app’s entry is ignored; when data group 15 is listed the signature must verify (`active_authentication`). **Chip Authentication and the mapping:** taken on the attested app’s word; an entry of either that is not `ok` is refused (`clone_check`), and when signed data group 14 advertises Chip Authentication one of the two must be reported as passed (`clone_check`). A passed mapping with nothing signed counts as a copy check. **Nothing at all:** refused with `copy_check_unavailable` unless the server’s `passport_chip_without_copy_check_accepted` is on (default off). The one U.S. passport read so far is such a chip. The mock’s `withoutCopyCheck` plays the setting; the mock does not parse the security object, so it takes a sent data group 14 as advertising Chip Authentication and a sent data group 15 as Active Authentication offered.
- **Limits and codes.** Security object 32 KB, each data group 256 KB, 1 MB in all, data group keys `1` to `16` (`malformed`). New refusals: `copy_check_unavailable`, `revocation_unavailable`, `unsupported`, `unsupported_key`. For `copy_check_unavailable` the app says “Can’t use this passport” and “No copy check. Use the site.”
- **`Accept-Language`** on the same calls. The app’s own sentences are English only.
- **A check the phone cannot make.** If the phone meets an Active Authentication key of a kind it does not know, it reports that entry as not `ok` and still forwards the signature. The server judges the signature itself, so the read is not refused for the app’s entry (fork PR #2, `b46bf98`).

**The copy check.** The rules are in the list above. The server cannot repeat Chip Authentication or the mapping, so for those it rests on attestation. It can check Active Authentication itself, and with the `boundActiveAuthentication` flag on (it is, in the production profile) the app gives it what it needs:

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

Three paths, answered by NIST SP 800-63A-4 ([IAL requirements](https://pages.nist.gov/800-63-4/sp800-63a/ial/), [Appendix A, Evidence](https://pages.nist.gov/800-63-4/sp800-63a/evidence/)), as identity-idp [#14224](https://github.com/GSA-TTS/identity-idp/pull/14224) and its `docs/idv-digital-evidence.md` apply them. Only what those pages say is quoted. Login.gov's IAL2 today is against Rev. 3, and the digital evidence pathway is Rev. 4, so every path below stays behind server flags that are off.

| Path | What NIST says | In the server draft |
| --- | --- | --- |
| Wallet mDL (a state's license in Apple Wallet or Google Wallet) | Appendix A lists “Mobile Driver's License (MDL)” as SUPERIOR, validated by “Validation of mobile security object” and “Revocation check if available”. The Digital Evidence Pathway (section 4.2.6.2) verifies SUPERIOR evidence by “confirming the applicant's possession of the evidence through the use of a local activation factor” and “the presentation of a cryptographically verifiable attribute bundle”. Section 4.2.4: “Each piece of SUPERIOR evidence SHALL be validated through the cryptographic verification of the evidence contents and the issuing source”. | IAL2 with **no selfie**. The issuer chain to the state's IACA root, the security object's validity and the document's expiry are checked, and the wallet's device signature over this request is the proof of the local activation (the phone's unlock). Behind `digital_id_satisfies_facial_match`. |
| Passport chip | The passport is SUPERIOR, validated by “Validation of stored PKI certificate”, verified by “Visual comparison of image on ID on stored in ID”, “Biometric comparison to image stored on ID” or “Biometric comparisons to issuing source records”. Evidence with no local activation, such as an ePassport, “must be verified through one of the other pathways.” The Biometric Pathway (4.2.6.3): “Using automated means to compare a facial image represented on or stored in the identity evidence” “to a live sample provided by the applicant”. A mailed code does not help: for STRONG and SUPERIOR evidence it goes to “a physical address (i.e., postal address) that was obtained from the evidence”, and a passport has none. | **A chip read alone is never IAL2.** Opened cold, the app's face step (`passportSelfie`, below) posts to `/verify/digital_evidence/selfie`, which compares it with the chip photo; only a match leads on to the Social Security number. The other route is a person's visual comparison (4.2.6.1), the agency verifier's. |
| Apple's or Google's ID made from a passport | Not a NIST-listed SUPERIOR type: the issuer is the platform, after its own proofing, not a state or the passport's country. | Refused for IAL2 unless Login.gov names the issuer in `digital_id_platform_id_issuers`. **Open question for Login.gov.** |

The rest is answered too. The Social Security number: section 4.2.5 calls for comparing it “against an authoritative or credible source”, so SSA (authoritative) or the resolution vendor (credible) both comply, and which one is a contract choice. Address and phone: NIST asks only that “the CSP SHALL send a notification of proofing to a validated address” and “SHOULD send the notification of proofing to the applicant's postal address”; Login.gov's phone or letter step is its own anti-fraud control, and stays. The pathway is recorded: “CSPs that offer multiple verification pathways SHALL record in the subscriber record which pathways were followed”, which the draft does as `verification_pathway` in proofing components.

Open for Login.gov, and only these: whether to trust the platforms' passport-derived IDs, and the move from Rev. 3 to Rev. 4.

Two cautions about the labels:

- “IAL1” in NIST’s current text includes proofing. In Login.gov’s own request values the legacy `http://idmanagement.gov/ns/assurance/ial/1` means sign-in only, and its tiers are `urn:acr.login.gov:auth-only`, `urn:acr.login.gov:verified` and `urn:acr.login.gov:verified-facial-match-required` (`lib/saml_idp_constants.rb` in identity-idp). Which of those each path can support is Login.gov’s decision, not this document’s.
- The table is a reading of the text, not a conformance claim. Nothing on a screen names a level.

### The camera reads the two lines; nothing of the page is sent

The passport opens and outlines the two lines the camera needs on the photo page, and the app asks for the camera only after that. When the app says “Found it”, the pages turn to the back of the book, the person rests the phone on the back cover and taps “Read the chip”. The closing motion waits for the server’s answer to the evidence, so a refusal never follows a success animation. This changes nothing on the wire. The recognised text is checked on the phone (`expo/src/chip/mrz-scan.ts`: every check digit, the same reading on three frames in a row), the passport number, date of birth and expiry date become the chip’s access key, and the app clears them on success or after more than a minute away from the form. No frame and no picture of the page is stored or sent. “Type it instead” stays for pages that will not read. After a wrong key, “Check details” returns to typing and preserves any entries for correction.

### The face picture

Opened cold, after a passport chip read the server answers `"next": "selfie"`, and the app's camera screen posts the face to the digital evidence steps instead, with the same body: `GET /verify/digital_evidence/selfie?document_capture_session_uuid=<uuid>` answers `{ "step": "selfie", "nonce", "expires_in", "capture"? }`, and `POST /verify/digital_evidence/selfie` (attestation, challenge = nonce) answers `{ "step": "ssn", "evidence": "passport_chip" }` on a match or `422 { "step": "selfie", "error": "selfie_no_match" | … }`. A wallet ID never gets this step. On the hand-off from the website: after a chip read the server may answer `"next": "selfie"`. The app then takes one picture of the person’s face and posts it. The server does the comparison and the liveness decision through whichever vendor Login.gov chooses ([the comparison](face-match-vendors.md)); the app holds no vendor credentials and calls no vendor.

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
- One exception, for testing and off by default (Sahil, 2026-12-16): a build made with `LOGIN_FACE_LIVENESS=rekognition` runs Amazon’s live check when the `GET` offers `"capture": { "kind": "aws_face_liveness", "session_id": "<uuid>", "region": "us-east-1", "credentials": { "access_key_id", "secret_access_key", "session_token", "expires_at" } }`. The credentials can start a liveness stream and nothing else. The app then posts `"selfie": { "liveness": { "provider": "aws_face_liveness", "session_id": "<uuid>" } }` with no `image`; the server fetches the result and the reference picture from the vendor itself and decides. `expires_in` is 180 on this path because the vendor’s session lasts three minutes. The design, the permissions and what has and has not run are in [face-match-rekognition.md](face-match-rekognition.md).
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

**Swift.** `Passkey.swift` takes the exclusions and the verification preference as of this commit. That change, and the salt for [a passkey in place of a password](#a-passkey-in-place-of-a-password), pass the Swift compiler’s type check against the iOS 27.3 SDK. Neither has been built into the app or run.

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

## Opened cold with a passkey or a digital ID: no email, no password

The store build's cold welcome offers only **Sign in with a passkey** and **Continue with your digital ID** (Sahil, 2026-12-31). The mock (`idp-mock/rails.mjs` and `core.mjs`) has everything below, and the app (`expo/src/login/handoff.ts`) calls exactly this. Consent, adding an email address and the drafts’ order of steps are in [#140](https://github.com/slavingia/gsa/pull/140); what the server drafts then settled is in [#145](https://github.com/slavingia/gsa/pull/145), on top of it; Android’s side of the passkey is [#139](https://github.com/slavingia/gsa/pull/139). Each part has a draft server pull request: [#14389](https://github.com/GSA-TTS/identity-idp/pull/14389) checks consent, [#14390](https://github.com/GSA-TTS/identity-idp/pull/14390) asks for an email address before an agency, [#14391](https://github.com/GSA-TTS/identity-idp/pull/14391) is `/api/app/passkey_sign_in`, [#14395](https://github.com/GSA-TTS/identity-idp/pull/14395) deletes an account that has no password, and [#14396](https://github.com/GSA-TTS/identity-idp/pull/14396) has someone with no password create one to finish verifying, and [#14404](https://github.com/GSA-TTS/identity-idp/pull/14404) lets their passkey do that instead. The rest: [#14313](https://github.com/GSA-TTS/identity-idp/pull/14313) starts the check, [#14352](https://github.com/GSA-TTS/identity-idp/pull/14352) makes the account and [#14355](https://github.com/GSA-TTS/identity-idp/pull/14355) takes the Social Security number, on top of [#14224](https://github.com/GSA-TTS/identity-idp/pull/14224). They are unmerged, with their flags off, and have run only in the server’s own tests, never with this app. [Where the drafts differ](#where-the-drafts-differ) is below. Every post carries the attestation header, which stands in for reCAPTCHA, and sends `X-Login-App` and `X-Login-App-Version`; 404 means the server does not offer it, and the app says so and points to the website.

| Request | Answer | What the server does |
| --- | --- | --- |
| `POST /api/app/digital_id_sessions` `{ consent_given: true }` | `201 { document_capture_session_uuid, expires_in }`, or `422 { error: "consent_required" }` for anything but the JSON value `true` | The person has just ticked the website’s consent box in the app. A refusal does not use up a try. A capture session with no website and no account behind it. The existing `GET`/`POST /api/verify/digital_id` and `/api/verify/passport_chip` then run on it unchanged |
| The verified wallet or chip post, on a cold session | `200 { verified: true, account: "new" \| "existing", next?: "ssn" \| "selfie" }` | Finds the account the evidence names, or makes one with no email and no password, and signs this app's session in (the session cookie, as on the website). When the digital-evidence IAL2 path is on and the account is not yet verified: `next: "ssn"` for a wallet ID, `next: "selfie"` for a passport chip, which then takes the face step (`/verify/digital_evidence/selfie`) first. The mock matches on name and date of birth, which is not safe enough: see the go-live issue |
| `GET /api/verify/passport_chip/passkey` then `POST`, on a cold session | as for the hand-off, plus `credential_id` | With no browser to confirm it, the passkey is added to the account at once |
| `GET /api/app/passkey_sign_in` | `200 { nonce, expires_in, public_key: { challenge, rp_id, allow_credentials: [], user_verification: "required", prf_salt? } }` | A challenge for a discoverable passkey, bound to this session, single use. `prf_salt`: see [A passkey in place of a password](#a-passkey-in-place-of-a-password) |
| `POST /api/app/passkey_sign_in` `{ nonce, credential_id, authenticator_data, client_data_json, signature, prf_output? }` (standard base64) | `200 { signed_in: true, next }`, or `401` with `passkey_unknown`, `passkey_invalid` or `passkey_unverified`, `422` with `nonce`, `403` with `attestation`, each as `error`. A locked account gets `429` `rate_limited`, and one that may not sign in gets `401` `banned` with `next: "/restricted"`, which the app opens | Finds the account by credential, checks the signature and the user-verified flag, signs this session in. `next` is usually `/account`, and may be another page the person has to see first, such as `/rules_of_use`, with or without a query string. The nonce lasts 300 seconds, works once, and is checked before the attestation |
| `GET`/`POST /verify/digital_evidence/selfie`, passport chip only | `200 { step: "selfie", nonce, … }`, then `200 { step: "ssn" }` or `422 { step: "selfie", error }` | The face compared with the chip photo, as in identity-idp #14224. Until it matches, the number below is answered `409 { error: "selfie_required", step: "selfie" }` |
| `POST /api/app/digital_id_sessions/ssn` `{ document_capture_session_uuid, ssn }` | `200 { result: "needs_phone", next: "/verify/phone" }`, `422 { result: "failed", error: "ssn_invalid" \| "ssn_no_match" }`, `429` | Checks the number with the name and date of birth from the digital ID (SSA match through the resolution step), never returns or logs it, at most five tries a session. Then the phone page (or a letter) is the next described page; after it, the last step encrypts what was verified, and the personal key page follows. Mock: a number ending 9999 does not match |

The account page for an account with no email sends no `data.email` and names the person from the ID. It links to `/add/email`.

### Adding an email address to an account that has none

An agency’s website looks up an email address, so the server asks for one before it sends the person there. These are described pages like any other, and the app has no screen of its own for them. The server side is [#14390](https://github.com/GSA-TTS/identity-idp/pull/14390), a draft; the app has only met the mock’s version.

| Page | `screen` | What it does |
| --- | --- | --- |
| `GET`/`POST /add/email` | `add_email` | One field, `user[email]`. OpenID Connect agencies get it first. A SAML agency would get it just before the page that shares information, so there a person who has to verify does that first. Before an agency the page says why, and its way back is “Back to” the agency |
| `GET /add/email/verify_email` | `add_email_sent` | “Check your email”. Its own form, `POST /add/email/resend`, sends the message again. The app adds **I confirmed my email**, which asks for this page again: once the address is confirmed, in any browser, it goes on to where the person was headed |
| `GET /add/email/confirm?confirmation_token=…` | none | The link in the email. It is on the server’s list of links that open the app, and the app opens it. Signed in, it goes on to the Rules of Use if they are still to be accepted, then to the agency’s request if there was one, and otherwise to `/account`. Signed out, it confirms the address and goes to sign-in |

### A passkey in place of a password

What was verified about a person is encrypted with their password. An account made from a digital ID has none, so the last step is one of these:

| The server’s `feature_passkey_unlock_enabled` | `/verify/enter_password` |
| --- | --- |
| Off, the default ([#14396](https://github.com/GSA-TTS/identity-idp/pull/14396)) | Sends the person to `/manage/password` to create a password, then asks for it |
| On ([#14404](https://github.com/GSA-TTS/identity-idp/pull/14404)) | Asks for the passkey, with a **Create a password instead** link |

With it on, a passkey is also asked for a secret that only it can make (WebAuthn’s PRF extension), and that secret does the encrypting:

- **The salt** is `prf_salt`, 32 bytes in base64url, on a page’s `webauthn` and in `GET /api/app/passkey_sign_in`. It is the same for everyone. Absent means off, and the app asks for nothing new.
- **The app** gives it to the phone’s passkey sheet as the PRF’s first input: `prf` on iOS 18 and later, `extensions.prf.eval.first` on Android.
- **The answer** is exactly 32 bytes in standard base64, in the field that `webauthn.fields.prf_output` names, or `prf_output` in the sign-in. If the passkey makes none, the app leaves it out and signing in still works.
- **`/login/password`** asks for the passkey once more when an agency needs what was verified and the sign-in did not open it. The store build draws that page when it asks for a passkey, and still not when it asks for a password.
- **The app keeps the secret nowhere** and never logs it.

The mock does this with `MOCK_PASSKEY_UNLOCK=1`. Not every phone’s passkeys can do it, and no real passkey has: the server has run with Chrome’s virtual passkey, and the app with the mock.

### Where the drafts differ

The app works with either answer. The mock follows the drafts where it can: a digital ID always makes a new account, and after the number come the passkey, the rules of use and the phone page, in that order. These still differ:

| | The mock | The drafts |
| --- | --- | --- |
| A number that does not match | Five tries a session | The website’s own limit, which counts for the account: five tries in six hours by default. Before there is an account, tries of the ID count against the phone’s attestation key |
| With no website asking | Always offered | Only where `idv_sp_required` is off. It is on in the server’s production defaults |
| The passkey’s answer | `verified` | The same. Neither sends the `credential_id` in the table above, and the app does not read it |
| The name on the passkey | The email address, or nothing | The email address, or “Login.gov”. Whether it should be the person’s name is open: the phone’s password manager keeps and syncs it |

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

## In person, by an agency's authorized employees (`verifierAgent`, off)

Design: [verifier-agents.md](verifier-agents.md). Server side: identity-idp `verifier_agents_enabled` (GSA-TTS/identity-idp#14225), roster in the Partner Portal (GSA-TTS/identity-dashboard#12), go-live slavingia/gsa#119. Mocked in `idp-mock/verifier.mjs` and tested in `idp-mock/verifier.test.mjs` and `expo/src/login/verifier.test.ts`.

Two phones, two Login.gov accounts. Both sign in with the session cookie, as the account pages do. Every GET answers with an `X-CSRF-Token` header (exposed to the app by CORS); every POST and DELETE sends it back. Agent routes need an AAL2 session. Every agent request also carries `X-Login-Managed-Device`, the token the agency's device management puts in the app's managed configuration, when the phone has one; the consent and subject routes never carry it. Errors: 401 `unauthorized`; 403 `not_an_agent` (removed, expired or never on a roster), 403 `training_expired` (the assessment is more than a year old) and 403 `device_not_managed` (no token, or not one of the agency's), all read again on every request.

| Route | Who | Answer |
| --- | --- | --- |
| `GET /api/verifier_agent` | anyone signed in | `{active:false}`, `{active:false, reason:"training_expired"\|"device_not_managed"}` for someone on a roster who can't verify anyone right now, or `{active:true, agent:{id,name,agency,location_id,expires_at,trained_until}}`. The app starts a check only on `active: true`; with a `reason` it says what is missing |
| `POST /api/verifier_agent/verifications` | agent | 201 `{id, status:"awaiting_consent", consent:{code, url, expires_at}, agency, location_id}`. `url` is `https://<idp>/verify/agent/<code>`, the QR payload; no web page is behind it. Code: 8 characters, 10 minutes. 429 `rate_limited` per agent |
| `GET …/verifications/:id` | agent | `{id, status, document?:{type,issuer,expires_on}, result?:{success,reason}}`. Statuses: `awaiting_consent consented evidence_verified awaiting_subject proofing verified failed expired cancelled`. No name, number or other personal detail, ever |
| `DELETE …/verifications/:id` | agent | `{status:"cancelled"}` |
| `POST …/verifications/:id/flag` | agent | body `{reason}` from `face_mismatch document_tampered coercion_suspected impersonation_suspected other` → `{status:"cancelled"}`; 422 `invalid_reason`. Ends it at once; to the person it is an ordinary cancellation |
| `GET …/verifications/:id/evidence` | agent, after consent | `{nonce, expires_in, passport_chip:true, mdl_proximity:true\|false}`. Asked immediately before the read; the passport option alone shows when `mdl_proximity` is false. 409 `not_ready` before consent |
| `POST …/verifications/:id/evidence` | agent | one of `{nonce, passport_chip:{sod, data_groups:{"1","2",…}, device:{access, clone_checks}, active_authentication:{signature}}}`, `{nonce, mdl_proximity:{device_response, session_transcript}}` (ISO 18013-5, the agent's phone is the reader), or `{nonce, mock_document:{…}}` (non-production only) → `{status:"evidence_verified", document}`. DG2 is required: 422 `portrait_missing`. Other 422s: `nonce`, `attestation` (app attestation over the nonce), the chip codes (`data_group_hash signature untrusted expired_document clone_check active_authentication malformed unsupported_document`) and `mdl_<code>`. The portrait stays on the agent's phone and is never returned |
| `POST …/verifications/:id/attestation/challenge` | agent | `{challenge, rp_id, allow_credentials, user_verification:"required", timeout}` |
| `POST …/verifications/:id/attestation` | agent | `{face_matches:true, statement:"in_person_v1", webauthn:{credential_id, authenticator_data, client_data_json, signature}}` → `{status:"awaiting_subject"}`. 422 `passkey_failed user_verification_required attestation_required evidence_required`. A fresh assertion by the agent's own passkey, UV required |
| `GET /api/verifier_agent/consent?code=` | the person | `{verification_id, agency, location_id, agent:{name}}`. 404 `not_found`, 422 `self`, 409 `already_verified` |
| `POST /api/verifier_agent/consent` | the person | `{code}` → `{verification_id, status:"consented"}`. Binds the verification to this account |
| `GET /api/verifier_agent/subject?verification_id=` | the person who consented | `{verification_id, status, agency, location_id, document?:{type}}`; anyone else 404 `not_found`. The details step opens at `awaiting_subject` |
| `POST /api/verifier_agent/subject` | the person who consented | `{verification_id, ssn, phone, residential_address:{address1,address2,city,state,zip_code}}` → 202 `{status:"proofing"}`. 422 `{error:"invalid", fields}`, 409 `not_ready` (not yet attested), 409 `agent_inactive` (agent removed or lapsed mid-flow), 429 `rate_limited`. 202 `{status:"failed"}` when a sign of collusion stops it before proofing (the agent's and the person's accounts used in the same browser or app, or the same phone number): the agent sees only the ordinary `not_verified`, and the reason is kept for review. The server runs its usual resolution and phone checks, emails the person, and records `verification_pathway: non_biometric`, `comparison_method: visual_comparison_by_agent`, `attendance: on_site`. `verified` means proofing passed; the person still finishes on their own account (confirm details, then password) |

The person's email is the account's; it is never sent. The app reads the consent code from a scanned `https://<idp>/verify/agent/<code>` link (an app link only in a build with the flag, `app.config.ts`) or as typed.

## Forms an agency collects (`hostedForms`, off)

Design: [hosted-forms](../hosted-forms/README.md#in-the-production-app-for-any-agency). Server side: identity-idp `hosted_forms_enabled` (GSA-TTS/identity-idp#14312, whose `docs/hosted-forms.md` is the full contract). Agencies write and publish forms in the Partner Portal, under its own `hosted_forms_enabled`. Mocked in `idp-mock/forms.mjs` and tested in `idp-mock/forms.test.mjs` and `expo/src/login/forms.test.ts`.

The session cookie says who the person is. Every answer to someone signed in carries `X-CSRF-Token`, and every POST, PUT and DELETE sends it back. Errors are `{error, url?}`; `url` is the page that fixes it, and the app follows it only on the server's own origin.

| Route | Answer |
| --- | --- |
| `GET /api/forms/:id` | No sign-in. `{id, version, digest, definition, agency, acr_values, prefill, sign_in_again, retention_days, max_bytes}`. `definition` is the form in the [published schema](../hosted-forms/schema.md), as text. `digest` is its SHA-256, which the app works out again. 404 `not_found`, 410 `retired` |
| `POST /api/forms/:id/submissions` | `{version, consent}`, where `consent` is the whole list of what Login.gov shares. 201 `{id, issuer, subject, form, keys:[{kid, role, seal, sign}], prefill, expires_at}`. 403 `sign_in_again`, `second_factor_needed`, `password_needed`, `identity_verification_needed`, `account_suspended`; 409 `version_changed`; 422 `consent_needed`; 429 `rate_limited` |
| `PUT /api/form_submissions/:id` | `{device, envelopes:{<kid>: envelope}}` → a receipt: `{id, form, agency, status, submitted_at, expires_at, device, statement}`. The same envelopes again get the same receipt. 409 `keys_changed`, `identity_changed`, `start_expired` (start again), `retired`, `already_sent`; 413 `too_large`; 422 `invalid_device`, `invalid_envelope`, `invalid_signature` |
| `GET /api/form_submissions` | `{submissions:[receipt + messages_waiting]}` |
| `GET /api/form_submissions/:id/messages` | `{device, keys, messages:[{id, sent_at, expires_at, signed_by, envelopes}]}` |
| `PUT /api/form_submissions/:id/messages/:uuid` | `{envelopes}` → `{id, sent_at}`. The phone makes the UUID, so sending it again is safe. 410 `closed`; 413 `too_large`, which for a message is far less than for answers |
| `DELETE /api/form_submissions/:id/messages/:uuid` | 204. This phone has saved it, and the server lets go of its copy |

What is sealed, in the envelope of [`envelope.ts`](../../expo/src/notify/envelope.ts), one for each of the agency's keys, its current one and its spare:

| | Signed by | Opens with | Bound to |
| --- | --- | --- | --- |
| Answers | The phone | Either agency key | `login-notify/reply/1`, client, subject, `form/<form>/<version>/<submission>`, device |
| A message to the person | The agency | The key inside the answers (`back`) | `login-notify/1`, client, subject, `status`, `form/<submission>/<message>`, device |
| A reply | The phone | Either agency key | `login-notify/reply/1`, client, subject, `form/<submission>/<message>`, device |

`device` is the RFC 7638 thumbprint of the phone's signing key. `statement` is a JWT (RS256, `typ: form-statement+jwt`) in which Login.gov names the client, the person, the form and the SHA-256 of each envelope. The app checks it against `/api/openid_connect/certs` and says so when it doesn't match.

An agency's link is `https://<idp>/forms/<id>`. No web page is behind it, so someone without the app gets the site's 404. To open the app it has to be added to the association files in GSA-TTS/identity-idp#14139, which list two paths today.

**In the store build** there is no password page, and a form that shares verified details needs them unlocked. A passkey does that only with GSA-TTS/identity-idp#14220. Until then the app says the form needs a password it can't take.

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

## Alerts

What the server would need for [alerts.md](alerts.md). The mock has all of it in `idp-mock/push.mjs` and `idp-mock/rails.mjs`; nothing is sent to Apple or Google.

Draft server code: [#14278](https://github.com/GSA-TTS/identity-idp/pull/14278) registers a phone, [#14293](https://github.com/GSA-TTS/identity-idp/pull/14293) sends, and [#14349](https://github.com/GSA-TTS/identity-idp/pull/14349) has the list and sends an alert when an account is signed in to or changed. They are unmerged, behind `native_app_push_enabled`, which is off, and have run only in the server’s own tests. Sending goes through Amazon Web Services, in a project that would hold Apple’s and Google’s keys ([#110](https://github.com/slavingia/gsa/issues/110)).

| Request | Body | Answer |
| --- | --- | --- |
| `PUT /api/internal/app/push_device` | `{ platform: "ios" \| "android", token, previous?, environment: "development" \| "production", kinds: ["sign_in", "account_change"], previews: boolean }` | `200 { registered: true, kinds, previews }`, `401` with no session, `422` for a token or platform it cannot use |
| `DELETE /api/internal/app/push_device` | `{ token }` | `200 { registered: false }`, also when the token was not known |
| `GET /api/internal/app/notices` | | `200 { notices: [{ id, kind, at, text }], unread }`, newest first, at most 50 |
| `POST /api/internal/app/notices/seen` | `{}` | `200 { unread: 0 }` |

All four need the signed-in session and, for the three that write, the session's CSRF token in `X-CSRF-Token`, like the passkey removal the app already calls. They pass through the attestation header like any other write.

Rules the server keeps:

1. A registration belongs to the account and outlives the session. It ends on sign-out from the session that made it, on `DELETE`, on account deletion, and when Apple or Google reports the token dead (`410` from APNs, `UNREGISTERED` from FCM). The last of these is not in the mock.
2. `previous` replaces a row and never adds one. A token already registered to another account moves to the new one.
3. An alert is built only from the fixed lines in the contract unless `previews` is true for that phone. The activity text is returned only by `GET …/notices`.
4. An alert is sent only for a kind the phone has on. Activity is listed either way.
5. The session that signs in is not alerted on the phone it signed in from.
6. Sending is rate-limited per account. Not in the mock.
7. Unknown kinds must be safe to add: an older app opens account activity for any kind.

The events the mock turns into activity are its own history lines. A real server would choose from its event log; the two kinds are the contract, not the list of events.

The drafts read Login.gov’s own event log, so their list is shorter on detail than the mock’s:

- A line says what happened, not at which website. The log does not record which website a sign-in was for.
- Adding an email address makes no event, so it makes no alert.
- A sign-in on a browser the person told Login.gov to remember makes no “signed in” event, so it makes no alert.

A sign-in somewhere else also ends the phone’s session, because Login.gov allows one session per account. The mock keeps both. So with a real server a tap on that alert finds the app signed out, and it says **Sign in to see it** before it shows the list.


### A line of state on an account link

The account page is drawn as a list of rows. A link in the page description may carry an optional `note`, one short line of state shown under its text (“3 sign-in methods”). The app draws the row without it. A link whose address ends in `/delete` is set apart at the bottom in red. The mock sends `note` for Sign-in methods, Verify your identity and Delete account.
