# Utah: what a pilot would look like

A proposal. No one in Utah's government has seen it, has been contacted, or has agreed to anything. In the
prototype, "State of Utah" is a stand-in issuer in this repository. This page separates what Utah's law says from
what is proposed. Section numbers are given only for text that was read.

## What Utah law requires

Utah enacted a state-endorsed digital identity program in 2026: S.B. 275, now
[Utah Code Title 63A, Chapter 20](https://le.utah.gov/xcode/Title63A/Chapter20/63A-20.html), in effect since
May 6, 2026. The chapter was read in full. What matters for an open issuance path:

| Section | What it says | What it means here |
| --- | --- | --- |
| 63A-20-301(1)(f) | The state must "allow a holder to choose a digital wallet that conforms with the requirements established by the department" | Wallet choice is the law. The open path is one way to deliver it |
| 63A-20-202 | The department makes the rules, and reports each year the "number of conformant digital wallets and verifier tools" | There will be a conformance process. It is not written yet |
| 63A-20-301(2)(e) | Open standards, free of licensing fees and patents | The protocol proposed here is published and free to implement. Whether it meets the statute's test is the department's call |
| 63A-20-301(2)(c) | Issuance and revocation infrastructure must sit "within a state-controlled data center located within the state" | **Utah's issuer cannot be hosted by anyone else.** Step 6 of the plan, hosted issuance, does not fit Utah. Open-source software that Utah runs itself does |
| 63A-20-301(2)(f) | The attributes: name, birth date, image, Utah residence address | What the stand-in credential carries |
| 63A-20-301(2)(g) | A holder can move to another compliant wallet | An open issuance path is how a second wallet would get the credential |
| 63A-20-301(1) | Works online and offline. Selective disclosure. Proving age without a birth date. Detecting compromise and recovering | The stand-in credential is an SD-JWT, which can show one fact. Offline presentation is not built here |
| 63A-20-301(3) | No tracking mechanism | See [what is logged](wallet-requirements.md#g-what-is-logged-and-by-whom) |
| 63A-20-302, -303 | Who is eligible: lawfully present, a Utah resident, identity proofed as the department's rules say | The stand-in checks a previous state's ID and a Login.gov credential. Whether Utah's rules would accept either is unknown |
| 63A-20-401 | A wallet provider's duties: tamper resistant, online and offline, a log only the holder can read, export or delete, selective disclosure, notice and consent | The checklist a wallet must pass in Utah. [Mapped here](wallet-requirements.md) |
| 63A-20-304(1)(a) | A governmental entity may not "convey a material benefit upon an individual for using a state digital identity instead of a physical identity" | Limits the incentive in step 5. See [federal acceptance](federal-acceptance.md#utahs-limit) |
| 63A-20-802 | Audits from January 1, 2028 | |

Other things Utah has published:

- **No one holds one yet.** The program's FAQ says no state digital identity had been issued as of October 2026,
  with small betas expected in early 2027 ([FAQ](https://sedi.utah.gov/faq/), read).
- **No technology is chosen.** The law names none. The draft implementation guide is format-neutral and lists
  candidates, including ISO 18013-5, W3C Verifiable Credentials, SD-JWT, and OpenID's issuance and presentation
  protocols ([guide](https://sedi.utah.gov/implementation-guide/introduction/), read).
- **The mobile driver's license program ends.** Utah's earlier mobile license program is repealed on
  January 1, 2027, and TSA lists Utah's mobile license as not accepted from that date
  ([TSA](https://www.tsa.gov/realid/realid-mobile-drivers-license-mdls), read).

### This is not a driver's license

The credential Utah's stand-in issues in the prototype is a **state digital identity**, not a mobile driver's
license and not an ID card. It says so on its face. That matches the law: the new program is about identity, and
the license program it follows is ending. Someone who moves to Utah and wants to drive still deals with the
Driver License Division, and that is out of scope here.

### An open question about the key

The law defines a personal digital identifier that is unique, created by the holder, provably under the holder's
control, and transportable. The stand-in credential is bound to a key in one phone. A key that cannot leave the
phone's hardware is the strongest protection against copying, and it is hard to square with "transportable". The
law's answer may be that the person gets a new credential in the new wallet (63A-20-301(2)(g)), which is what an
open issuance path provides. That reading is this document's, not the department's.

## The gap

California has credentials in use and no stated way for another app to qualify. Utah is the reverse: a law that
requires a way for apps to qualify, and nothing issued yet. Utah does not need to be persuaded that wallet choice
matters. The open question is which protocol carries it, and the department has not said.

## The pilot

**The question it answers:** can the department's conformance rules for wallets be written as tests an app passes
or fails, with the issuance protocol as the place those tests run?

**Scope.** Part of the betas the program already expects, not a separate program. One issuer, run by Utah in
Utah. Two or more apps from different makers, because one app proves nothing about choice.

### What Login.gov must show first

The same five things as in [California](pilot-california.md#what-logingov-must-show-first), and two more that
Utah's law adds:

6. A log that only the holder can read, export and delete (63A-20-401). **Not built here** to that standard.
7. Offline presentation (63A-20-301(1), 63A-20-401). **Not built here.**

And one thing Login.gov must not do: offer a Utah resident something for using the digital identity that a person
with a physical ID cannot get, if a federal agency counts as a "governmental entity" under Utah's definition. That
definition is in another chapter and was **not read**.

### Steps

| | Step | Who |
| --- | --- | --- |
| 1 | Publish draft wallet conformance requirements as testable statements | The department's program lead |
| 2 | Choose the issuance protocol for the beta, or choose more than one | The same, with the program's technical advisers |
| 3 | Stand up a test issuer in a state data center. [`issuer/`](../../issuer/) is one starting point and was written to be read, not to be deployed as is | State IT |
| 4 | Invite wallet makers to run the tests. Publish who passed | The program lead |
| 5 | Decide how a new resident is proofed, and whether another state's ID or a federal credential counts toward it | The department, by rule (63A-20-303) |
| 6 | Beta, with residents who volunteer | The program lead |
| 7 | Report, as the statute already requires | The department |

### Who decides

By role. No one has been approached.

- **The department that runs the program**, for the rules, the conformance process and the protocol.
- **The state's chief information officer**, for where the issuer runs.
- **The state privacy office and the ombudsperson the law names**, for the wallet's duties and complaints.
- **The Driver License Division**, for anything that touches a license or a state-to-state check.
- **The Legislature**, if a rule the department wants needs a change to the chapter.

### A realistic sequence

The program has its own calendar: betas in early 2027, audits from 2028. A pilot fits inside it or does not
happen. In order: requirements, protocol, test issuer, wallets tested, proofing rule, beta.

### Risks

| Risk | What would reduce it |
| --- | --- |
| The department picks a different protocol | The checklist is about what a wallet proves, not about one protocol. Most of it carries over |
| "A federal app" in a state whose law is built on the holder's control | The law's test is conformance, not who made the app. Login.gov passes the same tests as anyone or is not listed |
| The material-benefit rule | Offer nothing that depends on the digital form. See [federal acceptance](federal-acceptance.md#utahs-limit) |
| In-state hosting | Utah runs the issuer. Nothing here asks otherwise |
| The proofing shortcut. Accepting another state's ID plus a federal credential may be weaker than Utah wants | It is the department's rule to write. The prototype shows the mechanics, not the policy |
| The state-to-state check for a non-driver ID | Not verified here. The Driver License Division knows how it works today |

### What Utah would get

- Its wallet conformance requirement, already in law, in a form an app can be tested against.
- A way to count "conformant digital wallets" for the annual report that is more than a list of contracts.
- For a person moving to Utah, a first day that does not start from nothing. See [the move](README.md#the-move).

The one-page version is [an unsent draft](pitch-utah.md).
