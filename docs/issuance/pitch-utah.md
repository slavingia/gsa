# One page for Utah's digital identity program

> **Unsent draft.** Written to see whether the argument fits on a page. It has not been sent, no one in Utah's
> government has been contacted, and nothing in it has been agreed. Blanks are written `[[LIKE THIS]]`. Do not send
> it without filling them and without reading the statute again on the day.

To: `[[PROGRAM LEAD, BY ROLE]]`
From: `[[SENDER]]`
Re: Wallet choice under 63A-20-301(1)(f), as tests an app passes or fails

**Your law already says the hard part.** A holder may "choose a digital wallet that conforms with the requirements
established by the department". The department reports each year how many wallets conform. The open questions are
what the requirements are and how an app shows it meets them.

**A suggestion for the second question.** Let the issuance protocol be where conformance is checked. When an app
asks your issuer for a credential, it presents signed proof that it is the genuine app and that its key lives in
the phone's hardware. Your issuer checks that proof against requirements you published, and issues or refuses. A
conformant wallet is one your issuer will issue to. The list writes itself, and it is a list of results.

There is an open, final standard for exactly this exchange (OpenID for Verifiable Credential Issuance 1.0, with a
high-assurance profile) and public tests for both sides. Your draft implementation guide lists it as a candidate.

**Why it matters to a person.** Someone moves to Utah from California. They never drove. They hold a California ID
card in their phone and nothing from Utah. On their first day, the only thing that can vouch for them digitally is
another state's signature. An issuer that can ask a phone for a credential can read that signature, check it, and
treat it as one input to your own proofing, on your own rules. Then Utah issues its own identity, and the old
state's is canceled by the old state.

**What we read in the chapter and tried to respect.**

- The issuer runs in a state data center in Utah (63A-20-301(2)(c)). Nothing here asks otherwise. What we offer is
  source code you can read and run, not a service.
- No tracking (63A-20-301(3)). The issuer learns that it issued. It does not learn where a credential is shown.
- No material benefit for choosing digital (63A-20-304(1)(a)). We are not proposing one, and we would like your
  reading of where the line is.
- The log belongs to the holder (63A-20-401).

**What we are asking for.** That the beta include a test issuer that speaks an open issuance protocol, and that
two or more apps from different makers be invited to pass it. One app proves nothing about choice.

**What we have built.** A small open-source issuer and an app that receive from each other over this protocol,
with invented records, including the move described above: `[[LINK]]`. It has not been through the conformance
tests. It does not do offline presentation, which your law requires. It is there to be read.

**What we do not know and you do.** Which formats and protocols the department is leaning toward. How a new
resident will be proofed. Whether a federal app can be a conformant wallet at all under your rules.

**The ask.** Thirty minutes with `[[ROLE]]`, and a copy of the draft conformance requirements when there is one.

`[[SENDER]]`
`[[CONTACT]]`
