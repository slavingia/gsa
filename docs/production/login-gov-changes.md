# What Login.gov would have to change

The split, to start: **the website is where a person signs in, creates an account and manages it. The app is how they prove who they are with their passport.** The website sends a person to the app at the identity-verification step, the app reads the chip and hands the result back, and the person carries on in the browser. The first part of this page is what that hand-off needs. The second part is the later step, signing in inside the app, which is built and tested in this repo but switched off.

Nothing below has been asked of Login.gov or agreed to by anyone, and nobody there has seen it. File references are to GSA-TTS/identity-idp at `cfe211f` (2026-12-14).

A draft of the server side of the later step exists as code: [slavingia/identity-idp#1](https://github.com/slavingia/identity-idp/pull/1), a draft pull request inside a personal fork. It has not been sent upstream. Its Rails specs were not run (no Ruby 3.4.10 and no disk on the machine that wrote it); only 53 standalone examples ran. Where this page says “the draft”, it means that pull request.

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
  "digital_id": { "format": "…", "response": "…" }          optional
}
-> 200 { "verified": true }          may add "next": "selfie"
-> 422 { "verified": false, "error": "<code>" }
-> 404 / 410 / 429 as above
```

- `data_groups` holds only the groups the chip has among 1, 14 and 15, and `"2"` (the photo) only when the server asked with `portrait: true`.
- The answer carries no personal data and no address to go to. The app shows “Return to your browser” itself. The name and date of birth go into the `DocumentCaptureSession` result, where the browser’s signed-in session reads them as it does after a photo upload.
- `error` is one of `attestation`, `nonce`, `clone_check`, `data_group_hash`, `signature`, `untrusted`, `expired_certificate`, `revoked`, `mrz`, `expired_document`, `unsupported_document`, `data_group_missing`, `portrait_missing`, `malformed`, `chip_read_missing`, or a code starting with `digital_id`. The app has a sentence for each (`REFUSED` in `expo/src/login/handoff.ts`) and a general one for a code it does not know. A missing attestation header is `422` with `attestation`.
- No authenticity token: the request does not act on an account session.

**Attestation.** The header is the one described further down, with one difference: `client_data.challenge` is the chip nonce itself, not a value from `/api/internal/app_attestation/challenge`. `client_data` also signs the method, the path and the SHA-256 of the exact JSON body, so it covers the evidence. This is the request where attestation matters most: the server can check the country’s signature itself, but only the phone can check that the chip is not a copy.

**The copy check.** At least one clone check must be reported and all must be `ok`. The server cannot repeat Chip Authentication. It could check Active Authentication itself if the phone derived the chip’s eight-byte challenge from the nonce and forwarded the chip’s signature. The app does not do that yet: `activeAuthenticate` in `expo/src/chip/activeauth.ts` draws a random challenge, and threading the nonce through `readPassport` and returning the signature is a small change that was left for when it can be tried on a real passport. Until then the copy check rests on attestation.

**Which passports.** The draft’s issuing-source check passes only U.S. passports today, and the choice appears only on the choose-your-ID page. The app reads any ICAO chip; the server decides.

### Tying the person to the passport

**This is the open problem of the first launch.** A chip read proves the passport is genuine. It does not prove the person holding the phone is the person in it, and nothing in this design or in the server draft does that yet.

The obvious answer, comparing the website’s selfie with the photo in the chip, is not available today. identity-idp has no code that compares a selfie with a portrait: it sends the document images and the selfie to its vendor together and reads back a status. The options, and what each costs:

| Option | What it needs | State |
| --- | --- | --- |
| The vendor compares a live selfie with the chip’s photo | A vendor call that takes a reference portrait and a selfie. Whether either of Login.gov’s vendors offers one is unknown. The server would have to keep data group 2 long enough to send it | Not available. The draft hashes data group 2 when it is sent, does not store it, and never asks for it |
| An ID from the phone’s wallet, whose setup already tied a face to the passport | A server verifier for each wallet (HPKE, mdoc checks, trusted issuer certificates), and each vendor’s onboarding | The draft’s verifier refuses every presentation |
| The chip read counts only as document evidence | Nothing new. The website’s existing photo-ID-and-selfie flow is still required afterwards | Works today, and makes the chip read an addition, not a shortcut |

Until one of the first two exists, the third is what a first launch would be. The parts of the contract that prepare for the others:

**The chip’s photo.** If the server answers the `GET` with `portrait: true`, the app includes data group 2 and the server checks its hash against the security object; without it the answer is `422` `portrait_missing`. The draft keeps this off. The app takes no selfie.

**An ID from the phone’s wallet, sent along with the chip read.** Optional, and recorded only: it never changes whether the read is accepted and does not replace the selfie. The server says which presentations it can check:

```
"digital_id": { "apple_identity_document": true, "openid4vp_dc_api": { "request": "<the JSON to hand to Credential Manager, as a string>" } }
```

and the app adds to the `POST`:

```
"digital_id": { "format": "apple_identity_document" | "openid4vp_dc_api", "response": "<exactly what the platform returned>" }
```

| `format` | Where | What the app does | `response` |
| --- | --- | --- | --- |
| `apple_identity_document` | iPhone, iOS 26.0 and later | PassKit’s Verify with Wallet: `PKIdentityAuthorizationController.requestDocument` with a `PKIdentityPhotoIDDescriptor` asking for given name, family name, date of birth, document number and document expiry, `intentToStore: .willNotStore`, the request nonce being the UTF-8 bytes of `nonce`, and the app’s Apple merchant identifier | base64 of `PKIdentityDocument.encryptedData`. Encrypted to the server by PassKit; the app cannot read it |
| `openid4vp_dc_api` | Android | Hands the server’s `request` string, untouched, to Credential Manager (`GetDigitalCredentialOption`). The request would be OpenID4VP 1.0 over the Digital Credentials API, signed by the server with a certificate Google issued it, carrying the same `nonce` | The `credentialJson` string Credential Manager returns |

The app shows a wallet button only for a format the `GET` advertises. The draft advertises `openid4vp_dc_api` never, because it does not write a signed request yet, so on Android the step cannot appear. Wallet errors are `digital_id_unsupported`, `digital_id_no_trusted_issuer`, `digital_id_format`, `digital_id_mismatch` and `chip_read_missing`; the app treats every code that starts with `digital_id` alike. A `200` may add `"next": "selfie"`, and the app’s last screen then says a photo of the face comes next.

Later, not in this version: Samsung Wallet. It holds U.S. state driver’s licenses, not an ID made from a passport, and this app is about the passport. It also answers through its own relying-party kit and partner onboarding, not Credential Manager.

What is and is not confirmed about each wallet is in [the README](README.md#ids-in-the-phones-wallet).

The mock offers a wallet step only when started with `MOCK_DIGITAL_ID=1`, takes only the acted presentation the browser harness sends (`"format": "harness"`), and records it without letting it decide anything.

### What the server checks

1. The session exists, is not expired or cancelled, and the nonce is the one it gave this client for it.
2. The attestation header, with the nonce as its challenge.
3. Passive authentication: each data group’s hash is in the security object, the document signer’s signature over it holds, and the signer chains to a country signing certificate the server trusts and has not revoked. `expo/src/chip/evidence.ts` in this repo is the same check, with tests.
4. The machine readable zone’s check digits, the document type, and that the document has not expired.
5. At least one clone check, all `ok`.

Then it stores a result on the `DocumentCaptureSession` and the poll turns to 200.

A draft of this exists as code: [slavingia/identity-idp#2](https://github.com/slavingia/identity-idp/pull/2), a draft pull request inside a personal fork, stacked on #1 and not sent upstream. Its Rails specs were not run; 35 standalone examples passed. Nobody at Login.gov has seen it. The mock in this repo (`idp-mock/rails.mjs`) answers the same routes in a test mode that does not check the country’s signature.

### What this leaves out of the first launch

Signing in from the app, creating an account in the app, and the account pages. Those need something in place of reCAPTCHA and depend on the website’s markup; the hand-off needs neither. They are the next step, below.

## Next step: signing in inside the app

Built in this repo (`expo/src/login/server.ts`, `steps.ts`, `credential.ts`, the screens in `expo/src/login/later/`), tested against the mock, and switched off in the production profile. The app does what a browser does: it fetches the page, keeps the `_identity_idp_session` cookie, takes the authenticity token, posts the same form and follows the redirect.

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
