# The app as the identity provider's front end

A design sketch. It asks what it would take for the Login.gov identity provider to serve an API, with this app (web and native) as the pages in front of it, in place of HTML rendered by Rails.

This is Sahil Lavingia's concept. Nobody at GSA, Login.gov or any agency has asked for it, reviewed it or decided any of it. Every account, agency and record here is invented.

This API is the cleaner, later step. An app does not need it to start: [`../production/`](../production/README.md) is a small app that signs in against the pages identity-idp serves today, and lists what little the server would have to add.

- [`openapi.yaml`](openapi.yaml) is the contract.
- [`../../idp-mock/`](../../idp-mock/) is a dependency-free Node server that implements it with invented accounts.
- `expo/login/app/idp.tsx` and `expo/login/app/idp-account.tsx` are the screens, driven by `expo/src/idp/client.ts`.
- [`../../examples/agency-ui/`](../../examples/agency-ui/) is a second client, for an invented agency.

## What was read

The identity provider is [GSA-TTS/identity-idp](https://github.com/GSA-TTS/identity-idp), read from a clone at commit `cfe211fe82a280586c556b2a291e443e5d544389` (14 December 2026). Its `LICENSE.md` puts it in the public domain in the United States as a work of the U.S. Government, and waives rights elsewhere under CC0 1.0. Nothing was copied from it. This document names its paths and describes its behaviour. It was read, not run, so anything below about what it does comes from routes, file names and code, not from watching it work.

Three outside sources were fetched and read for the security positions, and are quoted where they are used:

- RFC 9700, *Best Current Practice for OAuth 2.0 Security* (January 2025).
- RFC 8252, *OAuth 2.0 for Native Apps* (October 2017).
- NIST SP 800-63B-4, *Digital Identity Guidelines: Authentication and Authenticator Management*, as published at pages.nist.gov/800-63-4.

## The short version

1. **Move every page a person sees into the app.** The server keeps the things only a server can do: protocol redirects, cookies, the TLS handshake with a PIV card, links that arrive by email, and a page for browsers without JavaScript.
2. **The server still decides what happens next.** The API is a state machine. The app asks "what step is next" and draws it. Which second step is required, whether identity verification is needed and whether consent must be asked again stay server decisions, as they are today.
3. **Agencies can build the pages around sign-in, and none of the pages inside it.** A password, a code or a passkey is entered only on Login.gov's own origin or in Login.gov's own app. That is a security property, and the standards say so in plain words.
4. **The cautions are conditions for the migration.** No-JavaScript use, Section 508 evidence, four languages, security headers and the authorization boundary each have a named condition to meet before a page's Rails version is retired. None is a reason to leave a page in Rails.

## Inventory

`config/routes.rb` is 583 lines with about 400 route and scope declarations. They group into 37 flows a person sees and 7 protocol surfaces.

The front end today is 354 `.erb` templates and 76 ViewComponent classes (`app/components`), with 80 `.tsx` and 112 `.ts` files (tests excluded) under `app/javascript`. Strings are in `config/locales/{en,es,fr,zh}.yml`; `en.yml` is 2,651 lines.

Each flow gets one of three answers:

- **Now**: the screen can move as soon as its endpoint exists.
- **After**: it moves once a named prerequisite is met.
- **Stays**: it stays on the server, with the reason.

"Built" means the mock and the app do it end to end. "Contract" means the step is in `openapi.yaml` and nothing more.

### Signing in and creating an account

| # | Flow | identity-idp today | Answer | Here |
|---|---|---|---|---|
| 1 | Sign in with email and password | `users/sessions` | Now | Built |
| 2 | Create an account: email, confirm, password | `sign_up/registrations`, `sign_up/email_confirmations`, `sign_up/passwords` | Now. The link in the email is a server address that redirects into the app (see "What stays"). | Built, with a code in place of a link |
| 3 | Reset a password | `forgot_password`, `users/reset_passwords` | Now, same note about the link | Built, with a code |
| 4 | Rules of use | `users/rules_of_use` | Now | Contract |
| 5 | Choose or switch the second step | `two_factor_authentication/options`, `users/two_factor_authentication_setup` | Now | Built |
| 6 | Authentication app (TOTP) | `two_factor_authentication/totp_verification`, `users/totp_setup` | Now | Built, verified per RFC 6238 |
| 7 | Text message or voice call | `two_factor_authentication/otp_verification`, `users/phone_setup`, `two_factor_authentication/sms_opt_in` | Now | Built for text messages; voice is contract |
| 8 | Backup codes | `two_factor_authentication/backup_code_verification`, `users/backup_code_setup` | Now | Built |
| 9 | Security key or passkey (WebAuthn) | `two_factor_authentication/webauthn_verification`, `users/webauthn_setup`, package `webauthn` | Now on the web. After, on native: a passkey module and the app's association with Login.gov's domain. | Built on the web in a marked test mode |
| 10 | Face or touch unlock | The same controllers with a platform authenticator, `users/webauthn_platform_recommended` | As 9 | As 9 |
| 11 | PIV or CAC | `two_factor_authentication/piv_cac_verification`, `users/piv_cac_login`, `/login/present_piv_cac` | The screens: now. The certificate step: stays. | Contract |
| 12 | Personal key | `two_factor_authentication/personal_key_verification`, `users/personal_keys` | Now | Contract |
| 13 | Remember this browser | `concerns/remember_device_concern.rb` (an encrypted cookie) | Now. The server still sets the cookie. | Built, with a token standing in for the cookie |

### Managing an account

| # | Flow | identity-idp today | Answer | Here |
|---|---|---|---|---|
| 14 | Account home | `accounts` | Now | Built |
| 15 | Add, change or remove an email; email language | `users/emails`, `users/email_language` | Now | Built for changing the address |
| 16 | Change a password | `users/passwords` | Now | Built |
| 17 | Add or remove a sign-in method | `users/auth_app`, `users/webauthn`, `users/edit_phone`, `users/piv_cac`; already JSON at `/api/internal/two_factor_authentication/*` | Now | Built |
| 18 | Connected services, and disconnecting one | `accounts/connected_services`, `users/service_provider_revoke` | Now | Built |
| 19 | History | `accounts/history` | Now | Built |
| 20 | Forget all browsers | `users/forget_all_browsers` | Now | Built |
| 21 | Doing something sensitive needs a recent sign-in | Recent-authentication checks in the controllers | Now | Built, as the error `reauthentication_required` |
| 22 | Delete an account | `users/delete` | Now | Contract |
| 23 | Lost every sign-in method | `account_reset/*`, `account_recovery/*`, `destructive_account_reset/*` | Now, with email-link landings as in 2 | Contract |
| 24 | "This wasn't me" | `event_disavowal` | Now, with the same note | Contract |

### Verifying identity

| # | Flow | identity-idp today | Answer | Here |
|---|---|---|---|---|
| 25 | Welcome, agreement, how to verify | `idv/welcome`, `idv/agreement`, `idv/how_to_verify` | Now | Built, as one step |
| 26 | Photos of an ID, and a selfie | `idv/document_capture`, `idv/image_uploads`, `/api/verify/images`; React (`document-capture`, 41 `.tsx` files) | Now on the web, where the React code runs as it is. After, on native: a camera capture step with the same quality checks. | Contract |
| 27 | Start on a computer, finish on a phone | `idv/hybrid_handoff`, `idv/link_sent`, `idv/hybrid_mobile/*` | Now. With the app installed this becomes an app link. | Contract |
| 28 | Social Security number | `idv/ssn`, `idv/enter_dob_ssn` | After: a replacement for the device-profiling script these pages load (see "Fraud signals") | Contract. This repo does not build a field that asks for one. |
| 29 | Check what was read; address | `idv/verify_info`, `idv/address` | Now | Built for the review step |
| 30 | Phone check | `idv/phone`, `idv/otp_verification` | Now | Contract |
| 31 | A letter in the mail | `idv/by_mail/*` | Now | Contract |
| 32 | In person at a Post Office | `idv/in_person/*`, `/api/usps_locations`; React (`address-search`) | Now | Contract |
| 33 | Password and personal key at the end | `idv/enter_password`, `idv/personal_key` | Now | Contract |
| 34 | A passport chip or a mobile ID as the evidence | Not in identity-idp. It is this concept's addition, using the readers already in the app. | After: the server has to check the signed document itself, or trust an attested app | Built, in a marked test mode |

### Agencies, and leaving

| # | Flow | identity-idp today | Answer | Here |
|---|---|---|---|---|
| 35 | Consent, and going back to the agency | `sign_up/completions`, `openid_connect/authorization`, `saml_idp` | The screen: now. The redirect: stays. | Built |
| 36 | Sign out | `sign_out`, `users/sessions`, `openid_connect/logout` | The screen: now. Logout that an agency starts: stays. | Built for the account's own sign-out |
| 37 | Outages and refusals | `vendor_outage`, `banned_user`, `sign_in_security_check_failed`, `users/service_provider_inactive`, `users/sp_handoff_bounced` | Now. Each becomes an error code the app draws. | The error shape is built |

### Protocol surfaces

| # | Surface | identity-idp today | Answer | Here |
|---|---|---|---|---|
| P1 | OpenID Connect authorize | `openid_connect/authorization` | Stays: a redirect endpoint | Built in the mock |
| P2 | Token, userinfo, keys | `/api/openid_connect/token`, `userinfo`, `certs` | Already JSON | Built in the mock (PKCE, ES256) |
| P3 | Logout started by an agency | `openid_connect/logout` | Stays: a redirect endpoint | A redirect in the mock |
| P4 | SAML | `/api/saml/*` | Stays: the POST binding is a server-made page that submits itself | Not in the mock |
| P5 | Discovery | `/.well-known/openid-configuration`, `/.well-known/ssf-configuration` | Already JSON | Built for OpenID Connect |
| P6 | Security event tokens | `/api/risc/security_events` | Already JSON | Not in the mock |
| P7 | Attempts API, proofing agent API | `/api/attempts/*`, `/api/proofing_agent/*` | Already JSON | Not in the mock |

### What is already JSON

Under `/api` today: the OpenID Connect token, userinfo and key endpoints; `/api/internal/sessions` (read and extend the session); `/api/internal/two_factor_authentication/{piv_cac,webauthn,auth_app}/:id` (rename or delete a sign-in method); `/api/verify/images` (document upload); `/api/usps_locations`; `/api/country-support`; `/api/logger` (front-end events); `/api/risc/security_events`; `/api/attempts/*`; `/api/proofing_agent/*`; `/api/service_provider`; health checks.

So the server already speaks JSON for protocol, for document capture, and for a first slice of account management. Sign-in, account creation, the second step and consent are HTML forms.

### What is already React, and what carries over

React is used for the pieces that are hardest as plain forms: `document-capture` (41 `.tsx` files), `address-search` (10), `components` (15), and `verify-flow`, `form-steps`, `step-indicator`, `validated-field` and `spinner-button`. The rest of `app/javascript/packages` is TypeScript without React: `webauthn`, `one-time-code-input`, `phone-input`, `password-strength`, `analytics`, `request`, `session`, `device`, `captcha-submit-button` and others.

- **Logic packages** (`webauthn`, `password-strength`, `analytics`, `request`, `session`) carry over as they are to the web build and, where they do not touch the DOM, to native.
- **React components** run unchanged in the Expo web build. On native they need counterparts, and the camera is the real work.
- **Translations** already reach JavaScript: `react-i18n` and `rails-i18n-webpack-plugin` hand keys from the locale files to the scripts that use them. The same export, widened from "keys a script uses" to "every key a screen uses", feeds the app. The keys and the translators' work are kept.
- **Templates and ViewComponents** do not carry over. The 354 templates are the size of the job. Most are small.

## What stays on the server

The list is meant to be short.

1. **Protocol redirect endpoints.** `/openid_connect/authorize`, logout, and the SAML endpoints are addresses an agency sends a browser to. They validate the request and redirect. After validation the redirect goes to the app (`/?authorization=<id>` in the mock) where today it goes to a Rails page.
2. **Cookies and the session.** The session stays in the server's store (`config/initializers/session_store.rb`: Redis, an encrypted serializer, the cookie `_identity_idp_session`). The server sets it and the page's script never reads it.
3. **The PIV and CAC certificate step.** The card proves itself in a TLS handshake with a separate service (`piv_cac_service_url` in `config/application.yml.default`). A script on a page cannot do that handshake, so the browser still goes there and comes back. The screens before and after move.
4. **Links that arrive by email.** Confirming an address, resetting a password and "this wasn't me" are links a person opens from their mail. The server receives the token, checks it and redirects into the app at the right step. (The mock uses typed codes so it can run without sending mail.)
5. **A page for browsers without JavaScript.** See the conditions.
6. **Headers.** Whatever serves the app's files also sends its Content-Security-Policy and the rest of what `config/initializers/secure_headers.rb` sets today.

## How the app takes over

### On the web

The Expo web build is a folder of static files. It is served from the identity provider's own origin, the same one the API is on. That one fact keeps most of today's security model:

- The session cookie stays first-party, `HttpOnly`, `Secure` and `SameSite`.
- Passkeys registered for that origin keep working, because the page asking for them is still on it.
- The address bar still says Login.gov.

A flow looks like this:

1. An agency sends the browser to `/openid_connect/authorize`. The server validates the client, the return address and PKCE, stores the request and redirects to the app with its id.
2. The app calls `POST /api/v1/flows` with that id and gets back a flow: an id and a `step`.
3. The app draws `step.kind` and posts what the person enters to `/api/v1/flows/{id}/steps/{kind}`. The answer is the next step, or an error in one shape.
4. At any point `GET /api/v1/flows/{id}` says where the flow is. A reload, a second tab or a phone that slept picks up from there.
5. The last step is `complete`, carrying the address to return to. The app goes there.

### On native

Two different cases.

**Login.gov's own app** is the same code as the web build. It is the first party: it talks to the API directly, and it holds a device-bound key in place of a cookie. Passkeys work once the app is associated with Login.gov's domain, which is how a passkey made on the web shows up in the app.

**An agency's app** does not embed any of this. RFC 8252 is direct about it: "This best current practice requires that only external user-agents like the browser are used for OAuth by native apps." Section 8.12 gives the reason: "the host application can record every keystroke entered in the login form to capture usernames and passwords, automatically submit forms to bypass user consent, and copy session cookies and use them to perform authenticated actions as the user." So an agency's app opens the system browser, or Login.gov's app through an app link when it is installed, and gets its answer back on a return address it has claimed.

A note on limits: there is IETF work on first-party apps signing in without a browser. It was not read for this document, and stage two would have to.

### Session and CSRF

The mock gives each flow a secret, sent as a bearer token, and each session a token. That is a stand-in so that the mock needs no cookie jar and its tests stay simple.

The design for the real thing:

- **Web**: the session cookie as today, plus a required custom header on every API call, plus a check of the `Origin` header. A form on another site cannot set the header, and a script on another site is stopped by the missing CORS grant.
- **Native**: a token bound to a key held in the device's secure hardware, proved on each request. identity-idp already has `app/forms/dpop_proof_form.rb`, so proof-of-possession is not new to it.
- **Flows expire** (15 minutes in the mock) and a finished flow cannot be replayed.

### Rate limits and lockouts

They stay on the server. `app/services/rate_limiter.rb` has twenty limit types today (sign-in attempts per user and address, one-time codes, password-reset mail, each proofing step and more), and `config/initializers/rack_attack.rb` sits in front. None of that changes. What changes is how a limit reaches the person: the API answers `429` with `retry_after`, or `422` with `attempts_remaining`, and the app says it in words.

The mock implements a subset so the screens have something real to draw: five wrong passwords lock an account for ten minutes, three wrong codes lock the second step, messages are capped per address, and an authentication-app code cannot be used twice.

### Bot defence

identity-idp wraps sign-in, account creation, password reset and phone setup in reCAPTCHA forms (`app/forms/*recaptcha_form.rb`). In the API each of those steps takes the token as one more field. On the web the same script produces it. On native the equivalent is the platform's app attestation, which says the request came from an unmodified copy of the app on a real device. That is a prerequisite for the native app taking real traffic, and a stronger signal than a browser can give.

### Analytics

`app/services/analytics_events.rb` defines 437 events, and almost all are logged by the server as a controller handles a request. In an API the server still sees every transition, so those events keep firing from the same service objects. Funnels do not have to be rebuilt in the client. Events that only the front end knows (a field focused, a camera permission refused) keep going to `/api/logger`, which exists for that.

The mock keeps a small event log at `/mock/events` to show the shape.

### Fraud signals

The identity-verification controllers around the Social Security number and the final check reference ThreatMetrix, which profiles the device with a script on the page. In the app that script has no page to run in. This is the largest open prerequisite: a device signal that works in the web build and a native one, agreed with whoever owns fraud. Until then those steps stay as they are, and they are marked "After" above.

## What "agencies build their own" can mean

It cannot mean an agency page that takes a Login.gov password, code or passkey.

- RFC 9700, section 2.4, on handing credentials to a client: "This grant type insecurely exposes the credentials of the resource owner to the client. Even if the client is benign, usage of this grant results in an increased attack surface (i.e., credentials can leak in more places than just the authorization server) and in training users to enter their credentials in places other than the authorization server." It "MUST NOT be used".
- The same section on stronger sign-in methods: it "is not designed to work with two-factor authentication and authentication processes that require multiple user interaction steps", and authentication with cryptographic credentials "may be impossible to implement with this grant type, as it is usually bound to a specific web origin."
- NIST SP 800-63B-4: "Two methods of phishing resistance are recognized: channel binding and verifier name binding." A passkey's key is "constrained to the domain in which it was created", which "prevents a falsified web page from being able to capture and reuse an authenticator output." A page on an agency's domain is, to the passkey, a different verifier. The passkey will not answer it.
- NIST on typed codes: authenticators "that involve the manual entry of an authenticator output (e.g., out-of-band and OTP authenticators) SHALL NOT be considered phishing-resistant because the manual entry does not bind the authenticator output to the specific session being authenticated." A code typed into an agency page can be relayed.

So the strongest sign-in method cannot work on an agency origin, and the weaker ones would teach people to type Login.gov credentials wherever a page asks.

The mock enforces it. The flow API refuses any request whose `Origin` is not Login.gov's front end, with `origin_not_allowed` and no CORS grant, and the passkey steps refuse an answer made for another origin. The agency example has a button that tries, and shows the refusal.

One honest limit: an `Origin` check stops a browser, not a server. An agency back end that relays what a person types is a phishing proxy, whoever runs it. What stops that is passkeys (which will not answer the agency's page), app attestation, and the agreement an agency signs.

### What an agency can own

Stated as tiers of a partner API, each with its own scope and agreement.

| Tier | The agency builds | Login.gov keeps |
|---|---|---|
| 0. Redirect | Nothing. This is today. | Everything |
| 1. Entry and exit | Its own page before (what it asks for and why, `login_hint`, starting at account creation) and its own page after (trading the code, checking the token) | Credentials, verification, consent |
| 2. App hand-off | An app that opens Login.gov's app by app link and gets the answer on a return address it has claimed | The same, shown in Login.gov's app |
| 3. Attested capture | Identity-verification capture steps in its own app or at its own counter: photos of an ID, an in-person check. It works under attestation, and submits evidence for Login.gov to verify. | The decision, the record, and every credential step |
| 4. Requests through the wallet | Requests for attributes that the person answers in the Login app, as the rest of this prototype shows | Consent |

The routes under `/api/proofing_agent/` suggest that a partner-facing proofing API is not a new idea for the service. This document does not claim to know how it is used.

`examples/agency-ui/` is tier 1: an invented agency's entry page and return page in its own design, PKCE, and a check of the ID token's signature, audience and nonce.

## Conditions for the migration

Each is a gate on retiring a page's Rails version.

**Browsers without JavaScript, and old browsers.** identity-idp measures this itself: `no_js_controller.rb` serves `/no_js/detect.css` and logs `no_js_detect_stylesheet_loaded`. Condition: publish that number and the browser-version spread, then decide. Either keep a small server-rendered path for sign-in (email, password, typed code) for as long as the number warrants, or retire it with notice. The web build must also state which browsers it supports and show a plain message on the rest.

**Section 508.** The current conformance evidence describes the current pages. Condition: each migrated screen is tested with screen readers, keyboard only, zoom and voice control on the web build, and with VoiceOver and TalkBack on native, and the conformance report is reissued. `react-native-web` renders real HTML roles and labels, but that has to be shown screen by screen. The screens in this prototype use labelled inputs, alerts for errors and 44-point targets. That is a start, and it is not evidence.

**Four languages.** Condition: the app ships English, Spanish, French and Chinese from the same keys as `config/locales`, with the missing-key checks that guard the Rails app today, before any screen replaces its Rails version. This prototype is English only.

**Security headers and Content-Security-Policy.** A static bundle makes a strict script policy easier, since there are no inline scripts. Condition: the web build runs under a policy at least as strict as `secure_headers.rb` sets now, including whatever styles `react-native-web` adds at run time, with integrity hashes on the bundle. This has not been tested here.

**Weight.** The web build's main script is 4.8 MB before compression, for the whole prototype. Server-rendered pages cost a slow phone much less. Condition: a sign-in entry bundle split from the rest, with a size and time-to-interactive budget measured on low-end devices.

**The authorization boundary.** A new public API, static hosting for the bundle and two store apps are new components. Condition: they go through the significant-change process, and the app's supply chain (npm, store signing keys, over-the-air updates if any) is inside the boundary and documented.

**App stores.** A native release waits on review, and a web deploy does not. Condition: every step's behaviour is decided by the server, so that a fix to a flow does not wait on a store. The state machine is designed for that.

## Order of work, and how parity is measured

1. **Contract first.** Add the flow API next to the controllers, calling the same form and service objects (`app/forms`, `app/services`), so that one set of rules backs both. No page changes.
2. **Account management.** People are already signed in, the stakes per step are lowest, and `/api/internal/*` is a precedent.
3. **The second step**, method by method, passkeys first.
4. **Sign-in, account creation and password reset.**
5. **Consent and hand-off.**
6. **Identity verification**, starting with the parts that are already React.
7. **Retire each Rails page** only after its replacement has met parity.

Each move runs both versions side by side for a share of traffic. Parity is read from the events the server already logs, since they fire for both:

- Completion rate for each step and for the whole flow.
- Error and lockout rates.
- Time to complete.
- The same numbers split by language, by device class and by assistive-technology use where known.
- Contact-centre volume for the flow.
- Fraud outcomes for the verification steps.

A screen that does worse on any of these for any group goes back.

## What runs here, and what is only written down

| | Runs end to end | Contract only |
|---|---|---|
| Sign in, wrong password, lockout | Yes | |
| Authentication app, backup codes, text message | Yes | Voice |
| The Login app answering instead of a text message, and turning text messages off ([design](app-approval.md)) | In the mock only. The app’s screens for it were removed: NIST’s 2025 guidelines no longer accept the method, and [a sign-in on a computer](../computer-sign-in/README.md) replaced it | A phone build; delivery through Apple and Google; recovery for people left with no method |
| Passkey | On the web, on `localhost`, in test mode (challenge, type and origin are checked; the signature is not) | Native; signature and attestation checks |
| Create an account, confirm an email, add a second step | Yes | Rules of use |
| Reset a password | Yes | |
| Remember a browser, forget all browsers | Yes | |
| Account: email, password, sign-in methods, connected services, history, sign-out | Yes | Delete, account reset, personal key |
| Identity verification | Passport chip and mobile ID, read from samples, in test mode | Photos, selfie, SSN, phone, mail, Post Office |
| Agency: authorize, consent, code, token, ID token, userinfo | Yes | SAML, logout from the agency, security events |
| An agency's own pages | Tier 1 | Tiers 2 to 4 |
| Signing a fact an agency's app sealed on the phone | Two routes, `POST /api/sealed_facts/seals` and `GET /api/sealed_facts/keys`. [`expo/SEALED.md`](../../expo/SEALED.md) has the design and its limits | Checking the app's attestation |

To run it:

```
node idp-mock/server.mjs          # API on 127.0.0.1:4180, agency page on 127.0.0.1:4190
cd expo && npm run start:login    # the app on localhost:8081
```

Open Account, then **Sign in against the API**. Or open the agency page and continue from there. With the mock stopped, the same screen says the API is not running.

## Stage two

Stage two is changing the real application. In outline:

1. Agree the contract with the people who own identity-idp. This one is a guess at theirs.
2. Build `/api/v1/flows` in Rails over the existing form and service objects, with the cookie session, the header and origin checks, and the existing rate limiter and analytics.
3. Decide the device-signal and attestation questions with the fraud and security owners.
4. Export the locale files to the app. Port the design system's components.
5. Do the accessibility testing and reissue the conformance report.
6. Take the new components through the authorization process.
7. Migrate in the order above, measuring.

None of that has been started, proposed or discussed with anyone.
