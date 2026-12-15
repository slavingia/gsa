# One page for the California DMV

> **Unsent draft.** Written to see whether the argument fits on a page. It has not been sent, the DMV has not been
> contacted, and nothing in it has been agreed. Blanks are written `[[LIKE THIS]]`. Do not send it without filling
> them and without checking every figure again on the day.

To: `[[DMV MOBILE ID PROGRAM LEAD, BY ROLE]]`
From: `[[SENDER]]`
Re: One question about how your issuer talks to your own app, and a small pilot if the answer is yes

**The question.** When the CA DMV Wallet app receives a mobile ID from your issuer, which protocol carries it? We
could not tell from what the DMV publishes.

**Why we ask.** Someone leaves California every day with a California ID in their phone. Take a person who never
drove and holds an ID card. They move to another state. That state needs to know who they are. Today they start
from nothing: a new app, a new photo of a plastic card, a new wait. Their California ID is signed by you and bound
to their phone, and it cannot be shown to the next state's issuer because the two sides share no way to ask.

The same is true in reverse for everyone who arrives.

**What exists now that did not two years ago.** An open, final standard for sending a credential to an app
(OpenID for Verifiable Credential Issuance 1.0, with a high-assurance profile), and public tests for both sides.
Your verifier, OpenCred, already speaks the matching standard for presenting.

**What we are asking for.** Not a contract and not an exception. A test:

- your issuer's test environment, test records only;
- one additional app, which first proves on real phones that it is genuine and that its keys stay in hardware;
- you set the bar. We have written a starting list you can change:
  `[[LINK TO wallet-requirements.md]]`;
- identification cards included, because people who do not drive have the fewest other options;
- a fixed end date, and you publish what happened.

**What does not change.** You authenticate your own resident, on your own page. You sign. You revoke. You can stop
issuing to any app on any day. Apple's, Google's and Samsung's wallets work as they do now.

**What we do not know and you do.** Whether the pilot's cap or its terms allow a new channel. Whether your TSA
waiver would need to describe it. What your vendor's roadmap says.

**What we have built.** A small open-source issuer and an app that receive from each other over this protocol,
with invented records: `[[LINK]]`. It has not been through the conformance tests. It is there so your engineers
can read the mechanics in an afternoon, not as something to deploy.

**The ask.** Thirty minutes with `[[ROLE]]` and your vendor to answer the first question.

`[[SENDER]]`
`[[CONTACT]]`
