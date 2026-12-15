# What a state gets: federal acceptance

Step 5 of [the plan](README.md#the-plan-in-six-steps) is the incentive. A state takes on work to issue over an open
path. What does it get back? This page says what could be offered, what is already true, and what could not be
verified. Nothing here is a commitment by Login.gov, GSA, DHS, TSA or anyone else, and none of them has seen it.

## The idea

When a person proves who they are to Login.gov today, they photograph an ID and Login.gov checks it against
records. A state credential that arrives cryptographically signed, from a key in the person's own phone, is
stronger evidence than a photograph of a plastic card and takes less of the person's time.

So: a credential a state issued over the open path, into an app that passed [the checklist](wallet-requirements.md),
could be accepted by Login.gov as identity evidence with fewer steps. The state's residents get a faster path to
every federal service that uses Login.gov, and the state did nothing but issue its own credential its own way.

## What is already true

| | | Source |
| --- | --- | --- |
| NIST's guidelines treat a mobile driver's license as digital identity evidence, checked by verifying its signature | SP 800-63A-4 gives "a mobile driver's license" as an example of digital evidence | [NIST SP 800-63A-4](https://pages.nist.gov/800-63-4/sp800-63a.html), read |
| The guidelines cover a wallet the person controls | SP 800-63C-4 covers subscriber-controlled wallets | [NIST SP 800-63C-4](https://pages.nist.gov/800-63-4/sp800-63c.html), read in part |
| Login.gov accepts mobile driver's licenses for identity verification | From Google Wallet and Samsung Wallet, with more sources said to be coming | [Login.gov accepted IDs](https://www.login.gov/help/verify-your-identity/accepted-id-type/) and [Nextgov, September 2026](https://www.nextgov.com/digital-government/2026/09/logingov-now-accepting-mobile-drivers-licenses/416146/), both read |
| TSA accepts some states' mobile IDs at checkpoints | Under a waiver process with stated criteria. California is on the list. Utah's mobile license comes off it on January 1, 2027 | [6 CFR 37.10](https://www.law.cornell.edu/cfr/text/6/37.10) and [TSA](https://www.tsa.gov/realid/realid-mobile-drivers-license-mdls), both read |

The direction already exists: Login.gov takes a state's mobile ID today, from two phone wallets. The proposal is
that the same acceptance reach a state credential held in any app that qualifies.

## What is not verified

| Claim | Standing |
| --- | --- |
| That the mobile ID path at Login.gov skips the phone-record check | **Unverified.** Login.gov's help pages still list verifying a phone number as a step. Nothing read says which steps a mobile ID replaces |
| That Login.gov is, or will be, the required front door for federal services | **Reported, not read.** An OMB memorandum from August 2026 and an executive order from September 2026 are described that way in search results. Neither document was read, so neither is cited here |
| That DHS would treat a credential issued over the open path the same as one issued through a state's current channels | **Unverified.** This was flagged as unverified in the plan this work started from, and nothing found since changes that. TSA's waiver is granted on a state's description of its own program |
| That a credential in a third-party app is covered by a state's existing TSA waiver | **Unknown.** See [the checklist](wallet-requirements.md#the-same-list-against-the-federal-rule) |

## Utah's limit

Utah's law says a governmental entity may not "convey a material benefit upon an individual for using a state
digital identity instead of a physical identity"
([Utah Code 63A-20-304(1)(a)](https://le.utah.gov/xcode/Title63A/Chapter20/63A-20.html), read). The purpose is
plain: nobody should be pushed into the digital form.

"A faster path" is a benefit. Whether it is a material one, and whether a federal agency is a "governmental entity"
under Utah's definition, are legal questions this document cannot answer. The definition is in another chapter
(63A-19-101) that was **not read**.

The safe design does not depend on the answer:

- The incentive is offered **to the state**, as acceptance of its credential, not to the person as a reward.
- A person with a physical ID gets the same federal service, by the path that exists today.
- What differs is how many steps it takes, which is already true of every way of proving identity. If Utah reads
  even that as a material benefit, then in Utah the offer is not made.

A pilot in Utah should ask this question before anything else in this page.

## What Login.gov would have to do

1. Decide which state credentials it accepts, by rule: the issuer's certificate is one Login.gov trusts, the
   credential's status is good, the app passed attestation.
2. Publish that rule, so a state knows what it is being offered.
3. Say which proofing steps the credential replaces and which remain, and why, against SP 800-63A-4.
4. Accept the credential from any app that qualifies. Its own app gets no preference.

Point 4 is what keeps this from being a way to favor one app. Login.gov as a verifier and the Login.gov app as a
wallet are separate roles. An incentive that worked only through Login.gov's own app would be a closed path with a
federal name on it.
