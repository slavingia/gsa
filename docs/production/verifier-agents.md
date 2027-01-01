# In-person verification by an agency's authorized employees

Flag `verifierAgent`, off in both profiles. The API is in [login-gov-changes.md](login-gov-changes.md#in-person-by-an-agencys-authorized-employees-verifieragent-off). Server: GSA-TTS/identity-idp#14225. Roster: GSA-TTS/identity-dashboard#12. Go-live: slavingia/gsa#119. Nobody at GSA or any agency has agreed to this.

## What it is

An agency keeps a roster of its authorized employees, each tied to their own Login.gov account, a location and an end date. One of them (the agent) verifies a person who is standing in front of them:

1. **Start** (agent's phone). The app shows agent mode only when `GET /api/verifier_agent` says `active: true`. The screen names the agency and location. An agent whose yearly assessment is out of date, or who is on a phone the agency doesn't manage, gets a screen that says so and no Start.
2. **Consent** (both phones). The agent's phone shows a QR code and the same 8-character code in letters. The person scans it with their own phone's camera (it is an app link to `/verify/agent/<code>`) or types it in Login with America, signed in to their own account, and agrees.
3. **Evidence** (agent's phone). The agent's phone reads the person's passport chip (the same reader as the passport path, with DG2 required) after a fresh nonce. A mobile ID read in person (ISO 18013-5, the agent's phone as the reader) is offered only when the server says `mdl_proximity: true`.
4. **Compare** (agent's phone). The chip's photo, as large as the screen allows, and the person in front of them. No camera, no picture taken, no score. A quiet **Something's wrong** opens **Stop and report** with five reasons; it is never a disabled button.
5. **Attest** (agent's phone). A box (“The photo is the person in front of me, and I checked their passport in person”) and **Confirm with your passkey**, a fresh WebAuthn assertion with user verification over a server challenge. A press with the box empty says so.
6. **The person finishes** (their own phone). Social Security number (masked, with Show), phone and home address. They go once to Login.gov and are cleared from the screen's state on send, on refusal and on leaving.
7. **Result** (both phones poll). Proofing runs on the server; `verified` means it passed and the person was emailed. They confirm their details and password on their own account to finish.

## The NIST pathway

The face comparison is the **non-biometric pathway of NIST SP 800-63A-4 §4.2.6.1**: a visual comparison by a person, on-site and attended. The server records `verification_pathway: non_biometric`, `comparison_method: visual_comparison_by_agent` and `attendance: on_site`. Remote attended and asynchronous comparison are not offered (asynchronous would need presentation attack detection and document presence checks). On-site attended proofing also asks that the operator can safely flag possible fraud: that is `POST …/flag`, which ends the verification at once and looks to the person like any ordinary cancellation. The mailed-code option does not apply to passports, which carry no address, so the phone step is required.

## What NIST asks of the CSP, and what the software does about it

SP 800-63A-4 puts these on the credential service provider (Login.gov). The software can hold a line or keep a record. Who trains people, who owns the office and who reads the flags are for people to settle, and are listed in slavingia/gsa#119. No assessor has looked at this.

| Requirement | What is built | What it does not do |
| --- | --- | --- |
| Agents are trained, assessed, and reassessed every year (3.12) | The roster holds the day each agent last passed. After 365 days they can't verify anyone, and each verification keeps the date that was current | Give the training or the test, or check that it happened |
| The CSP controls the location and devices (2.1.3); devices have baseline security (4.2.9) | An agent's requests are refused unless the phone sends the token its agency's device management installed. A token is accepted only for the team it belongs to | Tell one phone from another, or prove what the device management enforces. Someone who got the token out of a phone could reuse it. Whether an agency's office and phones count as controlled by the CSP is an open question |
| Insider threat controls against collusion (3.2.1) | The same browser or app used for both accounts, or the same phone number, stops the check. A comparison under 5 seconds, or a flag on an earlier check, is recorded. `rake verifier_agents:review` lists outcomes, flags and signals by agent and office | Catch two people with separate phones and accounts. Someone has to read the report |
| A way to flag fraud covertly (4.2.9) | **Something's wrong** ends the check, and the person sees an ordinary cancellation | Decide who gets the flag |

On iPhone the token is the `deviceToken` key of the app's managed configuration (`com.apple.configuration.managed`); on Android it is the `deviceToken` app restriction. Both are read in `expo/modules/login-device` and have never been compiled or run on a phone.

## Why the person types on their own phone

The agent is an agency employee, not Login.gov. If the number, phone and address were typed on the agent's phone, the agency would see them and its device would hold them. On the person's own phone, signed in to their own account, they go straight to Login.gov, and the agent's phone never receives a name, birth date, number or address: the server returns none of them to the agent, and `verifier.test.ts` holds that. It also binds the verification to the account of the person who consented.

## What is where

- App: `expo/src/login/app/agent.tsx` (agent), `expo/src/login/app/in-person.tsx` (the person), `expo/src/login/verifier/` (client, parts). Words in `A` in `words.ts`. The account page lists **Verify someone in person** for an active agent and **Verify with an agency employee** for an unverified account.
- Flags: the routes are in the production folder but listed in `PRODUCTION_PENDING`, not `PRODUCTION_ROUTES`, because `flags.test.ts` requires every `PRODUCTION_ROUTES` flag to be on in the store build. The test instead requires that each pending route's flag is off in production and that `_layout.tsx` guards it in a `Stack.Protected` with that flag. `EXPO_PUBLIC_LOGIN_VERIFIER_AGENT=1` turns it on in a developer's build; `src/release.ts` refuses it in a store build. Hiding it again if policy changes is that one flag.
- Mock: `idp-mock/verifier.mjs`. The sample roster has the invented Jordan account at “Bureau of Lakes and Ferries”, `LOC-0042`. `/mock/session?as=casey` signs in the invented Casey account, so two browsers can be two phones. With fixtures on, the harness's acted passkey is accepted.
- Pictures: `uv run --with playwright python expo/scripts/verifier_shots.py`, after an export with the flag on (its docstring has the command).

## What is acted, and what has run

In the browser harness the chip is the emulated sample chip, the passkey is acted, and the QR scan is typed: each says “Browser harness”. The sample chip's DG2 holds no picture, so an invented drawn face stands in and says so. None of this has run on a phone, against the identity-idp branch, or with a real passport.

## Open policy questions

- Who may be on a roster, how an agency vouches for its employees, and how long an entry lasts.
- Whether a mobile ID in person may stand in for the passport, and on what trust list.
- What the agency is told after (the mock tells it the outcome only) and what audit the agency may read.
- Whether an agency's employees, on its phones and in its offices, may act as Login.gov's agents at all (slavingia/gsa#119).
- Rate limits per agent and per location (the mock: 10 starts an hour per agent, 3 tries for the person's details).
- Whether the agent may see the document's expiry and issuer, which the status returns today.
