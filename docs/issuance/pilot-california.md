# California: what a pilot would look like

A proposal. The California DMV has not seen it, has not been contacted, and has agreed to nothing. In the
prototype, "California DMV" is a stand-in issuer in this repository. This page separates what California publishes
from what is proposed, and marks what could not be verified.

## What California does today

| | | Source |
| --- | --- | --- |
| Program | A mobile driver's license and ID pilot that began in August 2023, "limited to 60% of the state's licensed drivers" | [CA DMV Wallet](https://www.dmv.ca.gov/portal/ca-dmv-wallet/), read |
| Where the credential can live | The DMV's own app, and the phone wallets from Apple, Google and Samsung | The same page, and the [Governor's office, April 28, 2026](https://www.gov.ca.gov/2026/04/28/california-expands-mobile-drivers-license-to-samsung-wallet-continuing-dmvs-digital-transformation/), read |
| How many | See [the counts](#the-counts-do-not-agree) | |
| Verifying | OpenCred, the DMV's open-source verifier, supports OpenID for Verifiable Presentations and the VC API. The DMV publishes its ISO 18013-5 issuer root certificate | [mDL for technology developers](https://www.dmv.ca.gov/portal/ca-dmv-wallet/mdl-for-technology-developers/), read |
| Formats | ISO 18013-5 mobile documents, and W3C Verifiable Credentials | The same page, read |
| Federal acceptance | California is on TSA's list of states whose mobile IDs it accepts | [TSA](https://www.tsa.gov/realid/realid-mobile-drivers-license-mdls), read |

### The issuance protocol is not verified

The plan this work started from says California's issuer already uses OpenID for Verifiable Credential Issuance.
**That could not be confirmed from anything California publishes.** The DMV's pages name the presentation protocol
and the formats, not how a credential gets into the DMV's own app. The claim appears on a third-party directory of
wallets, on a page that could not be read. It is plausible. It is not verified.

No public issuer metadata for the DMV was found. Nothing was requested from any California system beyond reading
public web pages.

**The first question for the DMV is therefore a factual one:** does your issuer already speak this protocol to your
own app? If it does, the pilot below is mostly a policy decision. If it does not, it is also an engineering one.

### The counts do not agree

| Figure | As of | Who said it |
| --- | --- | --- |
| 1.7 million active, about 900,000 of them in the DMV's own app. More than 3.5 million people have applied since August 2023 | April 28, 2026 | Governor's office, read |
| "Over 4 million mDLs have been issued" | August 2026 | The DMV's vendor, read |
| "Over 3 million … provisioned" | October 2026 | The same vendor, on another page, read |
| "More than 4.2 million California residents have joined" | October 1, 2026 | [California Department of Technology, TA 26-12](https://www.cdt.ca.gov/resources/tech-alerts/ta-26-12-mobile-drivers-license-verification-for-accessca/), read |

The plan cited 3 million as of October. That figure is the vendor's, and it is lower than the same vendor's figure
for two months earlier. "Applied", "issued", "provisioned", "joined" and "active" are different things. The only
figure a state official has put a name to for credentials in use is 1.7 million active. This document uses that
one, and says "the most mobile IDs in use of any state" only as the vendor's claim.

### Whether another app can apply

Nothing public describes a way for an app outside those four to receive a California credential, and no rule that
forbids it was found either. **That is the gap.**

## An ID card, not a license

The person in [the move](README.md#the-move) never drove. California issues an identification card to a person who
does not drive, and the mobile program covers it: the DMV calls the credential a "mobile DL/ID".

In ISO 18013-5 terms there are two honest ways to issue a non-driver ID:

| Option | What it is | Standing |
| --- | --- | --- |
| The license document type, `org.iso.18013.5.1.mDL`, with the driving privileges empty | What AAMVA's guidelines say to do: an ID card "equivalent" has empty `DrivingPrivileges` and `DomesticDrivingPrivileges` | AAMVA mDL Implementation Guidelines 1.6, read. **This is what the reference issuer does** |
| A photo ID document type from ISO/IEC 23220, `org.iso.23220.photoid.1` | A separate document type for IDs that are not licenses | AAMVA's guidelines describe the 23220 series as not yet stable enough to rely on. The ISO text was not read |

The reference issuer treats the ID card as its own credential, `id_card`, with its own scope, beside
`driver_license`. A wallet asks for the one the person holds. The card in the app says "Identification card" and
"Not a driver's license", and verifying it shows no driving privileges because there are none in it.

Which option California's issuer uses for ID cards today is **not verified**.

## The pilot

**The question it answers:** can the DMV issue to an app it did not build and has no contract with, on the strength
of what that app proves, without lowering what it requires?

**Scope.** A few hundred volunteers who already hold a California mobile ID in the DMV's own app. One additional
app. Identification cards included from the first day, because people who do not drive are the ones with the
fewest other ways to prove who they are. A fixed end date.

### What Login.gov must show first

Before the DMV spends an hour on this, each of these should be a document or a test result, not a promise:

1. The app passes the phone-side proofs in [the checklist](wallet-requirements.md), sections A and B, on real
   iPhones and Android phones. **Not built here.**
2. A public run of the OpenID Foundation's wallet tests. **Not run here.**
3. An independent security assessment of the app, by an assessor the DMV accepts.
4. What the app logs and what GSA can see, in writing, matching [section G](wallet-requirements.md#g-what-is-logged-and-by-whom).
5. How one lost phone, or one bad app version, gets turned off, and how fast.

### Steps

| | Step | Who |
| --- | --- | --- |
| 1 | Answer the factual question: what does the issuer speak today? | The DMV's mobile ID program lead and its vendor |
| 2 | Decide what a third-party app must prove. Start from [the checklist](wallet-requirements.md) and change it | The DMV's information security officer and privacy officer |
| 3 | Publish issuer metadata for a test environment, with test records only | The vendor |
| 4 | Add the app's wallet provider certificate to the test issuer's trust list | The program lead |
| 5 | Issue test credentials to test phones. Run the refusal tests in the checklist against the test issuer | Both sides |
| 6 | Review: legal, privacy, and whether the federal waiver is affected | DMV counsel. The DMV's contact at TSA, asked by the DMV |
| 7 | Volunteers, with a way out and a fixed end date | The program lead |
| 8 | Publish what happened, including what failed | The DMV |

### Who decides

By role. No one has been approached.

- **The DMV director**, for whether to do it at all.
- **The mobile ID program lead**, for scope and timing.
- **The DMV's information security and privacy officers**, for what an app must prove.
- **DMV counsel**, for whether existing law and the pilot's terms allow a new channel.
- **The California Department of Technology**, if the pilot touches statewide identity services.
- **The vendor**, for what the issuer can do and what a change costs.

### A realistic sequence

No dates, because none of the people who would set them have been asked. In order:

1. The factual question, which is one meeting.
2. The requirements, which is the DMV's own work and the slowest part.
3. A test environment, which is weeks if the issuer already speaks the protocol and a project if it does not.
4. Review.
5. Volunteers.

### Risks

| Risk | What would reduce it |
| --- | --- |
| The federal waiver. TSA accepted California's program as the state described it. A new channel may need to be described to TSA | Ask before volunteers, not after. The DMV asks, not Login.gov |
| The pilot's cap. The program is limited by statute or by its own terms to a share of drivers | Volunteers who already hold a mobile ID do not add to the count. Counsel confirms |
| A weaker app gets in later, citing this one as precedent | That is the reason to publish requirements, not names. The bar is the checklist |
| Support load. A resident with a problem calls the DMV | The app sends people to its own help first. The pilot measures how many calls reach the DMV anyway |
| The vendor's roadmap | The first meeting includes the vendor |
| A federal app holding a state ID reads as a national ID | It is the state's credential, signed by the state, revocable by the state, in an app the person chose. The state can remove the app from its trust list on any day. Say that first |

### What California would get

- A tested answer to a question every state with a mobile ID will be asked: how does another app qualify?
- The move. A Californian who leaves can show their California ID to the next state from the app they already
  have, and a person who arrives can show their old state's. See [the move](README.md#the-move).
- One integration that serves any app that meets the bar, in place of one per app.

The one-page version is [an unsent draft](pitch-california.md).
