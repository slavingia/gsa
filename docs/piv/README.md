# A PIV card or CAC, verified, put in the wallet and shown

A design concept. It is not an official Login.gov, GSA or DoD product, and nothing here says or implies that GSA, Login.gov, the Department of Defense, any agency, the Federal PKI Policy Authority, Apple or Google has agreed to any of it. Every card, key, certificate and PIN in the repository is invented.

Three parts, one story:

1. **Verify the card.** The app reads a PIV card or a CAC and checks it the way the standards say to (`expo/src/piv/`).
2. **Put it in the wallet.** A credential is issued from the verified card, bound to a key on the phone (`expo/src/federal/`). It can be copied to the phone's own wallet like the other cards.
3. **Show it and check it.** The holder picks how much to show. A checker verifies the issuer's signature, the phone's key, the dates, freshness and the issuer's list of withdrawn credentials.

Open it at `?start=piv` (Jordan, a PIV card), `?start=cac` (Casey, a CAC), `?start=piv-reader` (a card that takes no PIN over the air) and `?start=piv-revoked` (the agency revoked the card).

## What is real and what is acted

| Step | In this repository | Status |
| --- | --- | --- |
| PIV command flow: SELECT, GET DATA, GENERAL AUTHENTICATE with the Card Authentication key (9E) | `piv/card.ts`, run against `piv/softcard.ts` | Real protocol and cryptography, against a card in software. PRs #21 and #22 wrote the reader; it has never read a physical card. |
| Certificate path, validity dates, policy OIDs, extended key usage | `piv/check.ts` | Real. Runs against the published Federal PKI CA certificates (`piv/fpki.ts`) and against a sample root for the sample cards. |
| CHUID signature (CMS SignedData by a PIV content signer) and CHUID expiry | `piv/cms.ts`, `piv/check.ts` | Real verification of a signature the generator made. Never parsed a CHUID from an issued card. |
| Revocation: OCSP (RFC 6960) and CRL (RFC 5280), next-update honoured, cached, fail closed | `piv/ocsp.ts`, `piv/revocation.ts` | Real. **Ran live** against Federal PKI and DoD services (below). The sample cards are answered by a sample responder, because no live service knows an invented certificate. |
| PIN: VERIFY, then GENERAL AUTHENTICATE with the PIV Authentication key (9A) | `piv/card.ts` `openForPin` | Real protocol against the soft card. Never run on a physical card. |
| Secure messaging for the virtual contact interface (SP 800-73-5 Part 2 §4, cipher suite 2) | `piv/sm.ts` | Real ECDH, KDF, AES and CMAC on both sides. **Unverified against a real card**: NIST publishes no numeric test vectors, and several byte-level readings of the KDF input and MAC chaining are my inference from the text. Treat as a draft until it has opened a session with an issued card. |
| Issuing the credential | `federal/issuer.ts` | Real ISO 18013-5 mobile document (CBOR, COSE_Sign1, salted digests, device key in the MSO), signed by a sample issuer whose key is in the tree. The issuer runs in the app's own process. In production it is a server. |
| Withdrawal | `federal/status.ts` | Real Token Status List in CWT form (draft-ietf-oauth-status-list), signed and verified. |
| Showing and checking | `federal/holder.ts`, `federal/verify.ts`, `app/check.tsx` | Real: the checker's screen is drawn from what verification returns, not from what the holder's screen said. The code on screen is still the placeholder that does not scan; the bytes are passed in memory. |
| NFC, a USB reader, Face ID, the phone's secure hardware | none | Not built. A browser cannot reach a card's chip. On a phone the radio is native (`piv/nfc.ts` is the seam). The device key here lives in page memory, not in a Secure Enclave or StrongBox. |
| Copy to the phone's wallet | `app/phone-wallet.tsx` | Acted, as for every other card. |

## What verifying a card takes

Sources: FIPS 201-3 (https://nvlpubs.nist.gov/nistpubs/FIPS/NIST.FIPS.201-3.pdf), SP 800-73-5 Parts 1 and 2 (July 2024, https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-73pt1-5.pdf and `pt2-5.pdf`), SP 800-78-5 (https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-78-5.pdf), SP 800-76-2 (biometrics; not used here), the Federal Common Policy CP v2.13 (idmanagement.gov), DoD X.509 Certificate Policy v11 (dl.dod.cyber.mil).

| Check | Standard | Code |
| --- | --- | --- |
| The card holds the private key: it signs a fresh challenge with key 9E, no PIN | FIPS 201-3 §6.2.3.2 (PKI-CAK) | `challengeSigned` |
| The certificate is for card authentication: policy `2.16.840.1.101.3.2.1.3.17` (PIV), `.3.19` or `.3.46` (PIV-I), critical EKU `2.16.840.1.101.3.6.8` | Common Policy §1.2, §7 | `CARD_AUTH_POLICIES`, `EKU` |
| Path to the Federal Common Policy CA G2, each certificate in date. DoD arrives through the Federal Bridge and the DoD Interoperability Root | Common Policy; DoD CP | `chain` |
| The certificate names this card: its FASC-N or card UUID equals the CHUID's | SP 800-73-5 Part 1 §3.1.2 | `belongs` |
| The CHUID is signed by a PIV content signer (EKU `.3.6.7`, policy `.3.39`) and has not expired | SP 800-73-5 Part 1 §3.1.2, FIPS 201-3 §4.2.1 | `verifyDetached`, `identifier` |
| The certificate has not been revoked | RFC 6960, RFC 5280, Common Policy §4.9 | `checkRevocation` |

With the PIN (level 2), also: the card accepted the PIN; key 9A signed the challenge; its certificate asserts `.3.13` (or PIV-I `.3.18`/`.3.45`, or a DoD policy under `2.16.840.1.101.2.1.11`); it names the same card, chains, is in date and not revoked; and over the radio, the card's secure-messaging key is vouched for by a content signer and carries this card's GUID.

**What the two levels prove.** PKI-CAK gives "some confidence" and authenticates the card, not the person (FIPS 201-3 §6.2.3.2; single-factor, AAL1 in SP 800-63-4 terms). A found or borrowed card passes it. PKI-AUTH with the PIN is two factors and high confidence (§6.2.3.1). So a level 1 credential says only "this phone read a valid, unrevoked card on this date", and the app says so before the person chooses. At level 2 the issuer also requires the name in the PIV Authentication certificate to match the Login.gov verified name, and refuses otherwise (tested).

**Contactless and the PIN.** SP 800-73-5 Part 1 Table 2: over the radio a card always gives the CHUID, the Card Authentication certificate and key, the Discovery Object and the secure-messaging signer. The PIV Authentication key and the PIN are available over the radio only through the virtual contact interface (VCI): secure messaging first, then VERIFY. VCI is optional and only on newer cards, and a card may also demand a pairing code. Otherwise the PIN needs the contact chip: a USB-C reader, through CryptoTokenKit (`TKSmartCard`) on iOS or USB CCID on Android. The app reads the Discovery Object, uses VCI when the card offers it, and otherwise says "This card needs a reader for its PIN" and offers the no-PIN level. The reader path is not built.

**CAC.** The CAC carries a PIV applet and its Card Authentication certificate asserts the common card-auth policy (DoD CP v11). Whether issued CACs answer over the contactless interface at all is not confirmed from a primary source; 32 CFR 161.6 speaks of adding the capability. Where the EDIPI sits in the FASC-N is likewise unconfirmed, and the code never reads it. Agency 9700 is DoD in SP 800-87r2.

## Live Federal PKI: what ran

`npm run fpki:live` in `expo/` (`FPKI_LIVE=1`; the normal suite skips it and stays offline). It asks the real status services named in real, published CA certificates about those certificates, and verifies each answer up to the issuing CA. Read-only, 15 requests, no scanning. Run from a Mac on a home connection, 2026-12-18 02:54 UTC:

| Certificate | Issued by | Asked | Answer | Time |
| --- | --- | --- | --- | --- |
| OCIO CA | US Treasury Root CA | CRL pki.treasury.gov | good | 393 ms, next update 2027-01-07T04:59Z |
| DHS CA4 | US Treasury Root CA | CRL pki.treasury.gov | good | 0 ms, next update 2027-01-07T04:59Z |
| Federal Bridge CA G4 | Federal Common Policy CA G2 | CRL repo.fpki.gov | good | 125 ms, next update 2027-01-10T14:31Z |
| DoD Root CA 3 | DoD Interoperability Root CA 2 | OCSP ocsp.disa.mil | good, signed by DOD NIPRNET OCSP 12T 4 | 238 ms, next update 2027-01-14T17:31Z |
| DoD Root CA 3 | DoD Interoperability Root CA 2 | CRL crl.disa.mil | good | 47 ms, next update 2027-01-15T18:59Z |
| DOD ID CA-62 | DoD Root CA 3 | OCSP ocsp.disa.mil | good, signed by DOD NIPRNET OCSP 12T 4 | 74 ms, next update 2027-01-14T17:16Z |
| DOD ID CA-62 | DoD Root CA 3 | CRL crl.disa.mil | good | 13 ms, next update 2027-01-15T18:38Z |
| U.S. Department of State PIV CA3 | U.S. Department of State AD Root CA | OCSP ocsp.pki.state.gov | good, signed by U.S. Department of State RootCA OCSP Responder | 128 ms, next update 2027-01-05T04:59Z |
| U.S. Department of State PIV CA3 | U.S. Department of State AD Root CA | CRL crls.pki.state.gov | good | 60 ms, next update 2027-01-05T04:59Z |
| U.S. Department of Education Agency CA - G5 | DigiCert Federal SSP Intermediate CA - G5 | OCSP ssp-ocsp.digicert.com | good, signed by DigiCert Federal SSP Intermediate CA - G5 OCSP Responder 2026-10 | 191 ms, next update 2026-12-24T21:23Z |
| U.S. Department of Education Agency CA - G5 | DigiCert Federal SSP Intermediate CA - G5 | CRL ssp-crl.digicert.com | good | 65 ms, next update 2026-12-18T14:45Z |
| Entrust Managed Services SSP CA | Entrust Managed Services Root CA | OCSP ocsp.managed.entrust.com | good, signed by Fed SSP OCSP Signer 4481077A DFW-VA2 | 100 ms, next update 2026-12-19T23:55Z |
| Entrust Managed Services SSP CA | Entrust Managed Services Root CA | CRL rootweb.managed.entrust.com | good | 66 ms, next update 2026-12-20T02:22Z |
| XTec SSP CA 1 | XTec SSP Root CA 1 | OCSP ocsp.xca.xpki.com | good, signed by XTec SSP Root CA 1 | 114 ms, next update 2026-12-18T11:43Z |
| XTec SSP CA 1 | XTec SSP Root CA 1 | CRL crl.xca.xpki.com | good | 86 ms, next update 2027-01-07T20:54Z |

Every responder was reachable and every signature verified, including delegated OCSP signers. What has **not** run: a status lookup for an end-entity certificate from a real card, because there is no real card here. The sample cards name `status.sample.invalid` and are answered by `piv/softresponder.ts`, a real OCSP responder in software with its own delegated signer. A real card on a phone build would take the live path through the same `checkRevocation`.

**Where the lookup belongs.** Not in a browser: most of these endpoints are plain HTTP with no CORS headers, so a page served over HTTPS cannot call them. On iOS, App Transport Security blocks plain HTTP unless the app declares exceptions for each host. The honest place is a server, as with the passport chip on the `login-production-profile` branch: the phone relays the card's answer to a challenge the server chose, and the server builds the path and asks the issuer. That also keeps one cache for everyone, hides each phone's address from the agency's responder, and lets the issuer re-ask later. No relay is built here.

**Failing closed.** `unreachable` and `unknown` never pass. A card whose issuer cannot be reached is not added (tested); the `/piv` reader shows "Not settled".

## The credential, and who issues it

Document type and namespace `gov.login.concept.federal-id.1` (unregistered, invented). Elements: `holds_valid_card`, `card_type`, `federal_employee`, `uniformed_service`, `affiliation`, `agency`, `agency_code`, `card_expiry`, `read_on`, `verification` (`card` or `card_and_pin`), `name_matches_card`, `given_name`, `family_name`. The names come from the Login.gov identity. **No FASC-N, card UUID or EDIPI is in the credential at all** (tested against the bytes of a full showing).

- The card signs `SHA-256("federal-id issuance" ‖ issuer nonce ‖ device public key)`, so a read cannot be replayed or moved to another phone (tested).
- `validUntil` is 30 days and never later than the card's or certificate's expiry (tested). Re-issue needs no new tap while the issuer's re-check of the card stays good.
- The MSO carries a `status` entry pointing at the status list. When the issuer re-asks the card's issuer and hears "revoked", or the card passes its expiry, the bit is set and checkers say no (tested). A checker with no list, a stale list or a tampered one also says no.

**Who the issuer is. This is the decision.**

- **Chosen for the concept: Login.gov attests.** The credential says "Login.gov saw a valid card from this agency on this date, at this level". One party can ship it for every agency with no integration, using only public PKI. It is not a derived PIV credential and must never be called one. Its weak points: it lags the agency (it learns of a separation only when the certificate is revoked, and only at the next re-check), and at level 1 it does not prove the holder is the cardholder.
- **The other: the home agency issues a derived PIV credential** under SP 800-157r1 (still a final public draft, November 2024, https://nvlpubs.nist.gov/nistpubs/SpecialPublications/NIST.SP.800-157r1.fpd.pdf). §2.2 requires PKI-AUTH (so the PIN) to bind it, only the home agency or its authorized agent may issue, and it is invalidated when the PIV account ends. It is authoritative and revocable at the source, and it needs every agency to run an issuer. DoD's Purebred is this model for DoD. GSA's Mobile PIV experiment (https://www.idmanagement.gov/experiments/gsa-mpiv-experiment/) explored it; it is an experiment, not a programme.

A workable path is both: Login.gov as an "authorized third party" issuer where an agency asks for that, the attestation everywhere else, with different document types so a checker can tell them apart. SP 800-63C-4 §5 (subscriber-controlled wallets, https://pages.nist.gov/800-63-4/) is the frame for the checker's side.

## Showing and checking

One-way code: the session transcript is `[null, null, ["LoginGovShow1", nonce, time, challenge-or-null]]`, signed by the device key. The checker rejects a code older than 60 seconds, a nonce it has seen, a wrong device key, a changed element, an untrusted issuer, an expired MSO and a withdrawn credential (all tested). A one-way code can be replayed to a *different* checker inside those 60 seconds; the `challenge` slot closes that when the checker can speak first. That slot is where this meets the general "verify someone" flow on the `verify-others` branch: its QR hand-off would supply the challenge, and `verifyShown` is the function it would call. Nothing here depends on that branch.

The credential has no photo. Level 1 plus no photo means a status-only showing proves "the phone in front of you holds a credential made from a valid card". That is enough for a discount and not for a door. The screen says "It won't unlock a door".

## The PIN

The rules the code and tests hold:

- The PIN goes only to the card. It lives in one screen's state, is cleared before the card is asked, when the screen closes and when the app leaves the foreground, and is passed as an argument, never stored, logged, sent, or put in a URL or the Activity record (`--case federal` checks the address, the page text, storage and Activity). The command buffer is zeroed after sending. A JavaScript string cannot be wiped, so a native build should take the PIN in a native secure field and hand the padded block straight to the card.
- The field is numeric, masked, 6 to 8 digits, autofill off. Blocking screenshots and the app-switcher preview is native work (`FLAG_SECURE` on Android, a cover view on iOS) and is not built.
- Tries left are read from the card with an empty VERIFY before anything is sent (`63 CX`) and shown beside the field. Nothing is retried. At 1 try left the app stops, explains, and continues only on an explicit choice. A blocked card (`69 83`) is told that only the issuing agency can unblock it. The no-PIN level stays available throughout.
- Over the radio the PIN travels only inside secure messaging (tested: the digits never appear in any command the soft card received). A card refuses VERIFY over a plain radio link.
- In the browser build the card is invented, the screen offers to fill in its invented PIN and says never to type a real one. Only a native build with a real card would ask for a real PIN.

This is an exception to "nothing is typed", and is written into `CLAUDE.md` as a proposed line awaiting a yes.

## What production needs

- A server-side verifier and issuer with keys in an HSM, the challenge issued by the server, and device keys attested by the phone (App Attest, Play Integrity key attestation).
- Native card transport: Core NFC `NFCISO7816Tag` with the PIV AID in the app's entitlement, Android `IsoDep`, and a reader path for the PIN. A test against real cards from several issuers before any claim that it works.
- A decision on the issuer (above), and for the attestation a legal reading of whether Login.gov may attest to another agency's credential, and the privacy assessment for holding "this person holds a card from agency X".
- An agreed re-check interval and status service; an agreement with relying parties on what each level may be used for.
- Policy: whether an agency permits its PIN to be typed into an app on a personal phone at all.

## To ask the Federal PKI and PIV teams

1. What OCSP and CRL usage do you expect from a consumer-scale app, and would you rather it go through one server-side cache than from each phone?
2. Is there, or could there be, a stapled status or a status-list alternative for PIV certificates?
3. The right trust anchors and the complete list of policy OIDs to accept for PIV, PIV-I and CAC authentication and card authentication, through the G4 to G5 bridge transition.
4. Are there test cards or a test CA that chain to a test root with live status services?
5. Could a wallet credential derived from a PIV card be issued under a Federal PKI policy as SP 800-157r1 anticipates, and by whom?
6. How many issued cards support the virtual contact interface, and how many demand a pairing code?
7. Do agencies allow PIN entry on a personal phone? Is there guidance?
8. What is DoD's policy on the CAC's contactless interface, and do issued CACs answer PKI-CAK over it?
9. May the CHUID be read and its agency code used this way by a party that is not the issuing agency?

## Open questions

- Should level 1 exist at all? It is the only level most cards allow over NFC today, and it is weak. The concept keeps it and labels it.
- Whether the MSO `status` element as written matches ISO/IEC 18013-5 second edition; taken from the IETF draft.
- Naming: "Federal employee" for affiliation code 1 only; contractors hold PIV cards too and get `federal_employee: false` with their affiliation.
