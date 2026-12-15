# An open way for a state to put its ID in any app that qualifies

A design, by Sahil Lavingia, for how a state credential could reach an app other than the three it reaches today.
It is a concept. Nobody at GSA, Login.gov, the California DMV, the State of Utah, AAMVA, DHS, TSA, the OpenID
Foundation, Apple or Google has seen it, asked for it or agreed to it. No state issued anything here, no state is
piloting anything here, and nothing in this folder has been sent to anyone. Every person and record is invented.

It is built far enough to run. [`issuer/`](../../issuer/) is a credential issuer a state could read in an afternoon,
and the prototype receives credentials from it over the real protocol. [What runs and what is acted](#what-runs-and-what-is-acted)
says exactly how far.

| Read this | If you are |
| --- | --- |
| [The problem](#the-problem) and [the plan](#the-plan-in-six-steps) | A DMV director deciding whether this is worth a meeting |
| [What a wallet must prove](wallet-requirements.md) | Whoever at a state would sign off on a new app |
| [California](pilot-california.md) and [Utah](pilot-utah.md) | Someone asking what a pilot would look like in that state |
| [`issuer/README.md`](../../issuer/README.md) | A Login.gov or state engineer |
| [Proposed AAMVA wording](aamva-proposal.md) | Someone who works on the mDL Implementation Guidelines |
| [Federal acceptance](federal-acceptance.md) | Someone asking what a state gets for doing this |
| [Sources](SOURCES.md) | Anyone checking a claim. Each is marked verified, corrected or unverified |

## The problem

A state that issues a mobile ID decides which apps may hold it. Today that is a short list, and each entry on it is
a separate arrangement:

- the state's own app, built by the state's vendor;
- the wallet that comes with an iPhone, through Apple's program for issuers;
- the wallets that come with Android phones, through Google's and Samsung's.

Each of those has its own contract, its own onboarding and its own way of sending the credential to the phone. None
of them is a door a fourth app can knock on. The California DMV's own page lists exactly these channels
([CA DMV Wallet](https://www.dmv.ca.gov/portal/ca-dmv-wallet/)), and nothing public describes how another app would
apply.

That matters for three kinds of people:

- **A person who moves.** Their old state's ID lives in one app or one phone wallet. Their new state may issue
  through a different one, or through none yet. Nothing carries over. [The move](#the-move) follows one person
  through it.
- **A person whose phone wallet does not carry their state.** Whether a state ID can be added depends on the state,
  the phone and the wallet all at once.
- **A state.** Every new channel is a new integration. Utah's 2026 law requires the state to let a person "choose a
  digital wallet that conforms with the requirements established by the department"
  ([Utah Code 63A-20-301(1)(f)](https://le.utah.gov/xcode/Title63A/Chapter20/63A-20.html)). A state cannot keep
  that promise one contract at a time.

The verification side already has an open answer: a verifier that follows ISO 18013-5, or OpenID for Verifiable
Presentations, can read any conforming credential. Issuance is where the standards were missing. AAMVA's current
guidelines say so in as many words (see [the proposed wording](aamva-proposal.md)).

They are not missing any more. OpenID for Verifiable Credential Issuance 1.0 is final (September 2025), its
high-assurance profile is final (December 2025), and the OpenID Foundation opened conformance tests for issuers and
wallets in August 2026. [Sources](SOURCES.md) has the links and what was and was not read.

## What the open path is

The issuer publishes, at a well-known address, what it issues and what an app must prove to receive it. An app that
can prove those things asks. The person signs in to the state and says yes on the state's own page. The state signs
a credential bound to a key in that phone and sends it.

Nothing about that names an app. The state's rule becomes "any app that proves these properties" in place of "these
three apps". The state still decides what the properties are, still authenticates its own resident, still signs,
and can still revoke. The state stays the authority for its own ID. An app that holds the credential, this one
included, is only where it is kept.

This sits alongside the phone makers' own channels. Apple and Google provision through their own programs and will
go on doing so. The aim is an open path next to those, not in place of them.

## The plan, in six steps

| | Step | Where it stands here |
| --- | --- | --- |
| 1 | **Login.gov goes first, as an issuer.** It already knows who a verified person is. It issues that as a credential over the open protocol with the high-assurance profile, and tests itself as an issuer and its app as a wallet against the public conformance suite. | The issuer and the wallet are built and speak the protocol to each other. The conformance suite was **not run** against either ([why](../../issuer/README.md#conformance)). Nothing was submitted. |
| 2 | **Publish what a wallet must prove, and pass it.** A checklist a state can test, not a promise. | [The checklist](wallet-requirements.md). The reference issuer enforces the parts a server can check, and in strict mode refuses this prototype's own browser wallet. The phone-side proofs are **not built**. |
| 3 | **Pilot with two states.** California, which has the most mobile IDs in use, and Utah, whose law already requires wallet choice. | Two plans, each grounded in what that state publishes: [California](pilot-california.md), [Utah](pilot-utah.md). Each has an unsent one-page draft. Neither state has been contacted. |
| 4 | **Get the protocol named in AAMVA's guidelines.** States follow them, and the section on provisioning still says the standards are being drafted. | [Proposed wording](aamva-proposal.md), marked as a proposal and sent to no one. |
| 5 | **Give states a reason.** A credential issued this way could count for more when a person proves who they are to the federal government. | [What could be offered and what is unverified](federal-acceptance.md). Utah's law limits this, and the limit is described there. |
| 6 | **Make it cheap.** A state should not need a vendor contract to try it. | [`issuer/`](../../issuer/) is about 2,200 lines with no dependencies. Whether it could be hosted for a state depends on the state: Utah's law says no ([Utah](pilot-utah.md#what-utah-law-requires)). |

## The move

One invented person ties the two pilots together, because a move between states is where today's arrangement fails
most plainly.

Riley Okafor lived in Fresno and never drove. Riley has a California **identification card**, not a driver's
license. Riley moves to Lehi, Utah.

1. **Before the move.** California puts Riley's ID card in the app. It is an ISO mobile document of the same type
   as a license, with the driving privileges empty, which is how AAMVA's guidelines say to issue an ID card
   ([details](pilot-california.md#an-id-card-not-a-license)).
2. **Login.gov issues its own credential:** that Riley is a verified person, with a current address. This is step 1
   of the plan, and it is the piece only Login.gov can supply.
3. **After the move.** Utah's issuer asks to see both. The app shows Utah the California ID and the Login.gov
   credential, each signed by its issuer and each presented with the key it was bound to. Utah checks the
   signatures, checks that both name the same person, and checks that the address is in Utah.
4. **Utah issues its own credential** into the same app. It is Utah's, signed by Utah, on Utah's terms.
5. **California's is canceled.** The stand-in for Utah tells the stand-in for California, which marks the card
   canceled on its signed status list. The app reads that list and shows the California card as canceled. It does
   not delete it or pretend it was never there.

Step 5 is the part to read carefully. Federal rules require a state that issues a REAL ID card to check with other
states and confirm the person "has terminated or is terminating" the prior one
([6 CFR 37.29](https://www.law.cornell.edu/cfr/text/6/37.29)), and AAMVA's guidelines note that the state-to-state
system limits a person to one driver record. In the prototype, two stand-in issuers do the equivalent directly with
each other. The invented California card is marked REAL ID compliant, so the federal rule would reach it. How a
real state learns of a move, how long it takes, and what happens to an ID card that is not a REAL ID card differ by
state and were **not verified** here.

The story is set today. It is generic on purpose: several million people move between states every year, and each
one of them meets this.

## What runs and what is acted

| | |
| --- | --- |
| **Runs, over the real protocol** | Credential offer. Issuer and authorization server metadata. Pushed authorization request with PKCE. The issuer's own approval page. Wallet attestation and its proof of possession. DPoP-bound tokens with a server nonce. The nonce endpoint. Key attestation. Proof of possession of the new key. Credential response. ISO 18013-5 mobile documents and SD-JWT credentials, signed and verified. A signed status list. Presenting two credentials to a third issuer. `python3 scripts/check_web.py --case issuer` starts the server and drives the app against it over HTTP. |
| **Runs, with no network** | The static page runs the same issuer code inside the page and exchanges the same messages with it. No request leaves the browser. |
| **Acted** | The three issuers. They are one program with three names, standing in for Login.gov, the California DMV and Utah's program. The person, the records and the photo. The state-to-state check. The keys, which are made when the server starts and are trusted by no real verifier. |
| **Not built** | Checking an iPhone's or an Android phone's attestation. Keys in a phone's secure hardware. The browser wallet says in its own attestation that it proves neither, and a strict issuer refuses it. |
| **Not run** | The OpenID Foundation conformance suite. Nothing here is certified, and nothing here says it conforms. |
| **Written from memory** | The ISO 18013-5 structures. The ISO text is sold, not published, and was not read. A real verifier has not checked these documents. |

## Out of scope

- Replacing or changing how Apple, Google or Samsung receive credentials.
- A national ID, a federal credential that stands in for a state's, or a shared database of residents. Each state
  issues its own, on its own terms, and can stop.
- The verifier side beyond what an issuer needs in order to check a previous state's ID.
- Driving privileges, and the state-to-state driver record system.
- Real attestation checks, real keys, production operations, and any legal conclusion about what a state may do.
- Contacting anyone. Every draft in this folder is unsent.
