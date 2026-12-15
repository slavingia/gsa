# What a wallet must prove

A checklist a state could test an app against before it sends that app a resident's ID. It is a proposal, written
for whoever at a state would sign off on a new app. No state, standards body or phone maker has reviewed it.

Each line says how to test it, where it comes from, and where this repository stands. "Enforced" means the
[reference issuer](../../issuer/) refuses a request that fails it and a test in
[`issuer.test.mjs`](../../issuer/issuer.test.mjs) proves the refusal. "Not built" means exactly that.

The words: the **issuer** is the state. The **wallet** is the app that holds the credential. The **wallet
provider** is whoever makes the app and vouches for each copy of it. For the Login.gov app that would be GSA.

## At a glance

| | A wallet must prove | A server can check it | Here |
| --- | --- | --- | --- |
| [A](#a-the-app-is-the-real-app) | It is the genuine app on a real phone | Yes, through the wallet provider | Format enforced. Phone check not built |
| [B](#b-the-key-lives-in-the-phones-hardware) | Each credential's key lives in secure hardware | Yes, through a key attestation | Format enforced. Hardware not built |
| [C](#c-the-request-comes-from-that-key) | The request comes from that key, now | Yes | Enforced |
| [D](#d-the-person-is-the-states-resident) | The person is the state's own resident | The state does this itself | Acted |
| [E](#e-a-copy-can-be-turned-off) | A lost phone or a bad app version can be turned off | Yes | Credential status enforced. Wallet status not built |
| [F](#f-the-person-chooses-what-to-show) | The person sees and chooses what is shown | Only by review of the app | Built for issuance. Not reviewed |
| [G](#g-what-is-logged-and-by-whom) | Use is not tracked, and the log is the person's | Only by review and audit | Described. Not audited |
| [H](#h-someone-independent-has-looked) | Someone other than the maker has tested it | Yes, by asking for the results | Not done |

## A. The app is the real app

**The requirement.** Before any personal data moves, the issuer knows the request comes from an unmodified copy of
a named app, on a phone whose operating system has not been tampered with.

**How it is proved.** The wallet provider checks the phone's own attestation and then signs a short statement, the
wallet attestation, naming the app and a key that copy holds. The issuer trusts the wallet provider's certificate
and checks the statement. The issuer never talks to Apple or Google.

- On an iPhone, the phone's proof is App Attest.
- On Android, it is hardware key attestation, with Play Integrity for the app.

**How to test it.**

1. Send a pushed authorization request with no wallet attestation. The issuer refuses with `invalid_client`.
2. Send one signed by a provider the issuer does not trust. Refused.
3. Reuse an attestation's proof of possession. Refused.
4. Send one made for a different issuer. Refused.
5. On a strict issuer, send one that does not say the app was verified. Refused.
6. With a modified app or a rooted phone, ask the wallet provider for an attestation. The provider refuses.

**Source.** OpenID4VCI 1.0, Appendix E, and HAIP 1.0, which requires wallet attestation for client authentication.
For federal acceptance of a state's mobile ID, 6 CFR 37.10(a)(1)(iii) asks a state to explain how it confirms the
applicant controls the device being provisioned.

**Here.** Tests 1 to 5 are enforced and tested. Test 6 is **not built**: the wallet provider in this repository
accepts only a statement that reads "This is a browser. No operating system vouches for this app or its keys." and
signs an attestation that says the same. It refuses anything labelled as an iPhone or Android proof, because it
cannot check one. What App Attest and Android key attestation contain is described here from memory of Apple's and
Google's developer documentation, which was not re-read for this document.

## B. The key lives in the phone's hardware

**The requirement.** The private key each credential is bound to was made inside the phone's secure hardware and
cannot be exported. A copy of the credential file is useless without the phone.

**How it is proved.** A key attestation: a signed statement from the wallet provider listing the new public keys
and how they are stored, using the standard's `key_storage` values. It rides in the header of the proof the wallet
sends with its credential request.

**How to test it.**

1. Ask for a credential with no key attestation. Refused.
2. Send a key attestation that does not list the key the proof was signed with. Refused.
3. Send one made for a different nonce. Refused.
4. On a strict issuer, send one whose `key_storage` is anything but hardware levels. Refused.
5. Try to export the key from a test phone.

**Source.** OpenID4VCI 1.0, Appendix D (`key-attestation+jwt`, `key_storage`, `user_authentication`). HAIP 1.0.
6 CFR 37.10(a)(1)(iv): the state confirms "that the mDL applicant possesses the mDL device private key bound to the
mDL during provisioning".

**Here.** Tests 1 to 4 are enforced and tested. The strict issuer accepts only `iso_18045_high` and
`iso_18045_moderate`. The browser wallet's keys are made with Web Crypto as non-extractable, which is a browser's
promise and not hardware, and its attestation says so with a value of its own that a strict issuer does not accept.
Test 5 is **not built**.

**Open question.** On an iPhone, App Attest vouches for the app and for one key it makes. Whether that reaches the
separate keys an app makes for each credential, to the level a state needs, is a question for Apple and for the
state. It is unanswered here.

## C. The request comes from that key

**The requirement.** Every request is tied to a key, to this issuer and to this moment, so a recorded request
cannot be replayed and a stolen token cannot be used.

**How to test it.** Each of these is refused by the reference issuer, and each has a test:

- a token request with no DPoP proof, with one for the wrong method or address, or without the server's nonce;
- a wrong PKCE verifier, or a code presented by a different wallet;
- a code used twice;
- a credential request with a plain bearer token, or with a DPoP key other than the one the token was bound to;
- a proof made for another issuer, a made-up nonce, or a nonce used twice.

**Source.** OpenID4VCI 1.0 (nonce endpoint, proof types). HAIP 1.0 and FAPI 2.0 (PKCE with S256, pushed
authorization requests, sender-constrained tokens). RFC 9449 for DPoP.

**Here.** Enforced.

## D. The person is the state's resident

This one is not the wallet's to prove. The state authenticates its own resident, on its own page, with its own
account system, before it issues. HAIP requires the authorization code flow for this reason: the person meets the
issuer directly, in a browser, and the app only carries the result.

The wallet's duties are narrow: open the state's page in the system browser and not in a web view it controls, and
never see the person's state password.

**Source.** HAIP 1.0. 6 CFR 37.10(a)(1)(v) and (vi) ask a state how it matches the applicant to its own record and
how it detects presentation attacks during provisioning. Both are the state's checks, not the wallet's.

**Here.** Acted. The stand-in issuer's page has one button, "Continue as Riley Okafor". The app opens that page in
its own window when it speaks to a running issuer.

## E. A copy can be turned off

**The requirement.** Three different things can be turned off, by three different parties:

| What | Who | How |
| --- | --- | --- |
| One credential | The state | A signed status list the wallet and any verifier can read |
| One copy of the app, such as a lost phone | The wallet provider | Stop issuing attestations for it. Publish its status if the attestation carries one |
| An app version with a flaw | The wallet provider | Refuse attestations below a version |

**How to test it.** Cancel a credential and read the status list from a fresh client: it says canceled. Present a
canceled credential to an issuer that checks: refused.

**Source.** IETF Token Status List (a draft). Utah Code 63A-20-301(1) requires a way to detect that a digital
identity is compromised and to recover it, and 63A-20-301(5) lists when the state may revoke.

**Here.** Credential status is enforced: the list is signed, names its own address, and is checked against the
issuer's certificate. The app shows a canceled card as canceled. Turning off one copy of the app is **not built**.

## F. The person chooses what to show

**The requirement.** Before anything leaves the phone, the app shows who is asking and for what, and the person
agrees. The app can show part of a credential, such as "over 21", without the rest.

**How to test it.** Review the app. Present a credential to a test verifier and confirm that only the requested
fields arrive.

**Source.** Utah Code 63A-20-301(1) (selective disclosure, and proving age without a birth date) and 63A-20-401
(notice and consent).

**Here.** When Utah's stand-in asks for the California ID and the Login.gov credential, the app lists the fields
and the person agrees. Only those fields are sent: a test checks that a hidden birth date is not in the bytes. No
independent review has been done.

## G. What is logged, and by whom

| Party | Should hold | Should not hold |
| --- | --- | --- |
| The state | That it issued a credential to a resident, when, and its status. What 6 CFR 37.10 asks for about provisioning | Where or when the credential is later shown |
| The wallet provider | That a copy of the app passed attestation, and its version | Which credentials that copy holds, and where they are shown |
| The app, on the phone | Each time something was shown: to whom and what | |
| The person | All of the above for their own phone, to read, export or delete | |

**Source.** Utah Code 63A-20-301(3) forbids a tracking mechanism, and 63A-20-401 requires the wallet's log to be
"accessible, exportable, and deletable only by the holder".

**Here.** The reference issuer keeps what it issued and what it canceled, in memory. The reference wallet provider
keeps nothing about a wallet after it answers. The app's activity list records that Utah was shown two credentials.
None of it has been audited.

## H. Someone independent has looked

A state should not take a maker's word. What exists to point at:

| Check | Who runs it | What it shows | Here |
| --- | --- | --- | --- |
| OpenID Foundation conformance tests for wallets | The maker, against the Foundation's suite. Results are public once submitted | The app follows the issuance protocol | **Not run** |
| The same for issuers | The state or its vendor | The issuer follows it too | **Not run** |
| The phone's own attestation | Apple or Google, per request | The app and the key are what they claim | Not built |
| The state's own conformance rules | The state. Utah's department must report the "number of conformant digital wallets" each year (63A-20-202) | Whatever the state decides | Utah's rules are not written yet |
| A security assessment of the app | An assessor the state accepts | The rest | Not done |

"Certified" and "conformant" are used nowhere in this repository for the issuer or the app, because no test run
supports either word.

## The same list against the federal rule

For a state that has, or wants, TSA's acceptance of its mobile ID, here is where each provisioning item in
[6 CFR 37.10(a)(1)](https://www.law.cornell.edu/cfr/text/6/37.10) lands when the wallet is not the state's own.

| 6 CFR 37.10(a)(1) | In an open path |
| --- | --- |
| (i) Encrypt data in transit and at rest | TLS in transit. At rest on the phone is the wallet's duty: [B](#b-the-key-lives-in-the-phones-hardware) and a review under [H](#h-someone-independent-has-looked) |
| (ii) Review repeated failed attempts | The state's issuer |
| (iii) Applicant controls the device | [A](#a-the-app-is-the-real-app) and [D](#d-the-person-is-the-states-resident) |
| (iv) Applicant holds the device key | [B](#b-the-key-lives-in-the-phones-hardware) and [C](#c-the-request-comes-from-that-key) |
| (v) Match the applicant to the agency's own record | The state's issuer, at [D](#d-the-person-is-the-states-resident) |
| (vi) Detect presentation attacks | The state's issuer, at [D](#d-the-person-is-the-states-resident) |
| (vii) Set `DHS_compliance` | The state's issuer. The reference issuer sets it on the invented ID card |
| (viii) Issue from the agency's own record | The state's issuer |
| (ix) Keep records as AAMVA's guidelines say | The state's issuer, and [G](#g-what-is-logged-and-by-whom) |

Whether TSA would read a state's waiver as covering a credential issued to a third-party app is **not known**. The
rule describes what a state must explain, not which apps may hold the result.
