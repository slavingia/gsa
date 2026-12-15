# Sources, and what each claim rests on

Every factual claim in this folder, marked one of three ways:

- **Verified**: the primary source was read for this work, and it says so.
- **Corrected**: the plan this work started from said something different from what the source says.
- **Unverified**: no primary source was read. The claim is either left out or marked where it appears.

"Read" means the page or document was fetched and read in December 2026. Nothing was requested from any state
system beyond public web pages, and no account was used anywhere.

## The six points of the plan

| | Claim | Standing | Source |
| --- | --- | --- | --- |
| 1 | OpenID for Verifiable Credential Issuance 1.0 is a final specification | **Verified.** Final, dated September 2025 | [Specification](https://openid.net/specs/openid-4-verifiable-credential-issuance-1_0-final.html), read |
| 1 | The High Assurance Interoperability Profile 1.0 is final | **Verified.** The Foundation reports it final in December 2025 | [Specification](https://openid.net/specs/openid4vc-high-assurance-interoperability-profile-1_0-final.html), read |
| 1 | The OpenID Foundation offers self-certification for issuers and wallets | **Verified.** Announced August 7, 2026. Running the tests is free. Going on record costs a fee | [Announcement](https://openid.net/openid4vp-and-openid4vci-conformance-tests-are-complete-and-open-for-self-certification/) and [test instructions](https://openid.net/certification/conformance-testing-for-openid-for-verifiable-credential-issuance/), read |
| 1 | Login.gov could issue and self-certify | A proposal. Nothing was run or submitted. See [conformance](../../issuer/README.md#conformance) | |
| 2 | What a wallet must prove | A proposal: [the checklist](wallet-requirements.md). The protocol parts cite the two specifications above. App Attest and Android key attestation are described from memory, not re-read | |
| 3 | California's issuer already uses this protocol | **Unverified.** Nothing the DMV publishes names its issuance protocol. The claim was found only on a third-party directory page that could not be read | [CA DMV Wallet](https://www.dmv.ca.gov/portal/ca-dmv-wallet/) and [developer page](https://www.dmv.ca.gov/portal/ca-dmv-wallet/mdl-for-technology-developers/), read |
| 3 | California has 3 million mobile IDs as of October | **Corrected.** That is the vendor's figure, and it conflicts with the vendor's own 4 million for August. The Governor's office said 1.7 million active on April 28, 2026. See [the counts](pilot-california.md#the-counts-do-not-agree) | [Governor's office](https://www.gov.ca.gov/2026/04/28/california-expands-mobile-drivers-license-to-samsung-wallet-continuing-dmvs-digital-transformation/), [vendor](https://spruceid.com/success-stories/california-dmv-mobile-driver-license), [vendor](https://spruceid.com/learn/mdl-adoption), [CDT TA 26-12](https://www.cdt.ca.gov/resources/tech-alerts/ta-26-12-mobile-drivers-license-verification-for-accessca/), all read |
| 3 | Utah's law requires wallet choice | **Verified.** 63A-20-301(1)(f) | [Utah Code Title 63A, Chapter 20](https://le.utah.gov/xcode/Title63A/Chapter20/63A-20.html), read in full |
| 3 | Utah would issue a "license" this way | **Corrected.** Utah's program issues a state digital identity, not a license. Its mobile license program is repealed January 1, 2027. Nothing has been issued yet | The chapter, the [program FAQ](https://sedi.utah.gov/faq/) and [TSA](https://www.tsa.gov/realid/realid-mobile-drivers-license-mdls), read |
| 4 | AAMVA's guidelines do not yet name an issuance protocol | **Verified.** Version 1.6 (July 2026), section 10.1, says the standards "are being drafted". It does not mention OpenID4VCI | The guidelines, read. Announced [here](https://aamva.org/publications-news/aamva-news/now-available-aamva%E2%80%99s-mobile-driver-license-(mdl)-implementation-guidelines-v1-6) |
| 4 | States must follow the guidelines | **Verified** for participants in AAMVA's Digital Trust Service, and the federal waiver rule incorporates them | [AAMVA](https://www.aamva.org/identity/mobile-driver-license-digital-trust-service/for-issuing-authorities) and [6 CFR 37.10](https://www.law.cornell.edu/cfr/text/6/37.10), read |
| 5 | A state credential could earn a faster federal proofing path | A proposal. NIST's guidelines allow a mobile license as digital evidence. **Verified** that far | [SP 800-63A-4](https://pages.nist.gov/800-63-4/sp800-63a.html), read |
| 5 | The path skips the phone-record check | **Unverified** | [Login.gov accepted IDs](https://www.login.gov/help/verify-your-identity/accepted-id-type/), read, does not say |
| 5 | Login.gov accepts mobile licenses | **Verified.** From Google Wallet and Samsung Wallet | The same page, and [Nextgov](https://www.nextgov.com/digital-government/2026/09/logingov-now-accepting-mobile-drivers-licenses/416146/), read |
| 5 | DHS acceptance | **Unverified**, as the plan itself flagged | |
| 5 | Utah forbids a material benefit for using the digital form | **Verified.** 63A-20-304(1)(a). Whether it reaches a federal agency is **unverified**: the definition is in 63A-19-101, not read | The chapter, read |
| 6 | An open-source issuer makes it cheap | Built: [`issuer/`](../../issuer/). Cost to a state was not estimated | |
| 6 | Hosted issuance | **Corrected** for Utah: 63A-20-301(2)(c) requires issuance infrastructure in a state-controlled data center in the state | The chapter, read |

## The move between states

| Claim | Standing | Source |
| --- | --- | --- |
| A state issuing a REAL ID card must check other states and confirm the prior card is terminated or being terminated | **Verified** | [6 CFR 37.29](https://www.law.cornell.edu/cfr/text/6/37.29), read |
| The state-to-state system limits a person to one driver record, and REAL ID to one license or card | **Verified** as AAMVA's guidelines describe it | Guidelines 1.6, read |
| How a state learns of a move for a non-driver ID that is not a REAL ID card | **Unverified** | |
| An ID card is issued as the license document type with empty driving privileges | **Verified** as AAMVA's guidance | Guidelines 1.6, Note 4, read |
| A separate photo ID document type exists in ISO/IEC 23220 | Stated from the guidelines' discussion. The ISO text was **not read** | |
| Which of the two California uses for ID cards | **Unverified** | |
| Several million people move between states each year | General knowledge. No figure is cited because none was looked up | |

## What the code rests on

| Part | Standing |
| --- | --- |
| OpenID4VCI 1.0 messages and HAIP 1.0 choices | Written against the two final specifications, read |
| ISO 18013-5 mobile document structures | **From memory.** The standard is sold and was not read. Not checked by any real verifier |
| SD-JWT, SD-JWT VC, the Token Status List, DPoP (RFC 9449), attestation-based client authentication | **From memory** of the IETF documents, which were not re-read for this work |
| X.509 certificates | Written by hand. Cross-checked in tests by Node's own certificate parser |
| Conformance | **Not run.** See [`issuer/README.md`](../../issuer/README.md#conformance) |
