# Proposed wording for AAMVA's mDL Implementation Guidelines

> **This is a proposal by the author of this repository. It is not AAMVA's text, AAMVA has not seen it, and it has
> not been sent to AAMVA or to anyone else.** It is written in the guidelines' style so that it can be discussed,
> and everything in the box below is new.

## Why the guidelines

States follow them. AAMVA's Digital Trust Service requires participating issuing authorities to adhere to
ISO 18013-5 and to the guidelines, version 1.6
([for issuing authorities](https://www.aamva.org/identity/mobile-driver-license-digital-trust-service/for-issuing-authorities), read).
Federal rules incorporate them by reference ([6 CFR 37.10](https://www.law.cornell.edu/cfr/text/6/37.10), read). A
protocol the guidelines do not name is one a state has to justify by itself.

## What version 1.6 says now

Section 10 covers provisioning. Its introduction gives an issuing authority two duties: provision accurately and
securely, and, before exchanging sensitive information, confirm that the app and the hardware "support the
functional requirements of the Issuing Authority". It then says (version 1.6, July 2026, section 10.1, read):

> At this time, standards, mechanisms and approaches according to which this can be achieved are being drafted.
> Until such time as these standards can be referenced, Issuing Authorities should take extra care to achieve the
> goals noted.
>
> The remainder of this section provides guidance on select provisioning topics. This section will be expanded as
> relevant standards become available.

Version 1.6 does not mention OpenID for Verifiable Credential Issuance. It discusses OpenID for Verifiable
Presentations where it covers ISO/IEC 18013-7.

The standards that sentence waits for now exist. The issuance protocol became final in September 2025 and its
high-assurance profile in December 2025. Both dates are before version 1.6 was published, so the omission may be a
choice and not an oversight. That is a reason to ask, not to assume.

## Proposed text

A new subsection in section 10, after the introduction. "SHOULD" and "MAY" are used as the guidelines use them.

> **10.x Provisioning over an open protocol (PROPOSED)**
>
> An Issuing Authority that provisions an mDL to an mDL app remotely SHOULD support OpenID for Verifiable
> Credential Issuance 1.0 (OpenID4VCI) as profiled by the OpenID4VC High Assurance Interoperability Profile 1.0
> (HAIP), in addition to any other provisioning method it supports.
>
> When it does:
>
> 1. The Issuing Authority SHOULD publish its Credential Issuer Metadata, including each credential it offers and
>    the key attestation it requires, so that the requirements an mDL app must meet are stated in one place.
>
> 2. The Issuing Authority SHOULD authenticate the applicant itself, using the authorization code flow, and SHOULD
>    NOT rely on the mDL app to assert who the applicant is.
>
> 3. Before issuing, the Issuing Authority SHOULD verify a wallet attestation, to confirm the mDL app, and a key
>    attestation, to confirm that the mDL device key is held in hardware that meets the Issuing Authority's
>    requirements. This is one means of meeting the responsibility in 10.1 to confirm that the app and the hardware
>    support the Issuing Authority's functional requirements.
>
> 4. The Issuing Authority SHOULD decide which mDL apps it provisions to by stating the requirements an app must
>    meet and the evidence it accepts, and SHOULD publish both. The Issuing Authority remains free to set those
>    requirements, to refuse any app, and to stop provisioning to an app at any time.
>
> 5. An Issuing Authority that issues an identification card as an mDL with empty driving privileges SHOULD offer
>    it as a credential separate from the driver's license, so that an mDL app can request the one the holder has.
>
> 6. Each mDL SHOULD carry a reference to a status mechanism that any mDL app and any mDL reader can check without
>    an account with the Issuing Authority.
>
> 7. An Issuing Authority MAY accept an mDL issued by another Issuing Authority, presented from the holder's
>    device, as one input when it establishes a new resident's record. Doing so does not replace any check that
>    law or the State-to-State system requires.
>
> Nothing in this subsection limits provisioning through a device maker's own program.

## Notes on the wording

- **"In addition to"** and the last line are deliberate. This asks for a door, not for any existing one to close.
- **Item 4** is the substance. Everything else is how. A state that publishes requirements has made a rule. A
  state that publishes a list of apps has made a set of contracts.
- **Item 5** comes from the guidelines' own Note 4, which says an ID card equivalent has empty driving privileges.
  It turns that into something an app can ask for by name.
- **Item 7** is the move between states. It is a MAY, and it says what it does not replace. The guidelines already
  note that the State-to-State system limits a person to one driver record.
- **What is left out.** Nothing here says which apps qualify, names any app, or sets a hardware level. Those are
  each state's to decide.

## What would have to be true first

AAMVA's working groups would want evidence, not a paragraph. The honest list:

- at least one issuing authority has provisioned this way in production or in a published pilot;
- at least two independent mDL apps have received a credential from the same issuer;
- conformance results from the OpenID Foundation's tests exist for both sides;
- the ISO work on provisioning, if any is under way, does not point somewhere else. **This was not checked.**

None of those is true of this repository. [The reference issuer](../../issuer/) shows the mechanics and nothing
more.
