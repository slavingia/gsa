# Verify someone

**Unaudited demonstration code.** Casey Morgan volunteers at Cinder Mill. Its trades training grant, the people, the records and the issuers are invented. No agency is involved. Cinder Mill decides whom to fund.

## What the phones check

[The sample issuers](scripts/make_answers.ts) sign once, offline. Each signs a Pedersen commitment `C = rG + vH` with its own disposable P-256 key. G is the [ristretto255](https://www.rfc-editor.org/rfc/rfc9496) base point. H is a [hash to the group](https://www.rfc-editor.org/rfc/rfc9380#appendix-B) with a fixed label. The signature covers the source, field, domain, commitment and a common digest of the sample set so different sets cannot be spliced. Only public keys are pinned. The answering page fetches the sample values and random openings. Running `npx tsx scripts/make_answers.ts` in `expo/` replaces all the fixtures and keys together.

[The proof](src/verifier/range.ts) works in whole years on December 13, 2026 (8 bits) and whole dollars of 2025 household income (24 bits). The grant's household measure is a separate sample from adjusted gross income in Records. Issuers are trusted to enforce these domains.

* For **under T**, Yes proves that `T − 1 − v` is in range. No proves that `v − T` is in range. Equality gives No. “At least” reverses the answers.
* The phone commits to each weighted bit with blinds summing to the distance's blind. A Schnorr OR proof shows each commitment opens to zero or its power of two. The verifier checks their sum against `(T − 1)H − C` or `C − TH`. A negative distance cannot wrap into this small range.
* For veteran status, the phone proves knowledge of the opening of `C − answer·H` to zero.

[Fiat–Shamir challenges](src/verifier/proof.ts) bind the proof to the signed statements, answer and omission choices, question and bit positions, and full request including the asker, one-use key, time, purpose, questions and 32-byte nonce. A skipped item carries no credential. A decline carries no answers. A failed check never becomes No.

## Where the demonstration stops

Two pages in one browser act the handoff over BroadcastChannel. Use one pair at a time. The first other listening page gets the request. The encrypted reply really crosses between them using the [existing JWE code](src/online/jwe.ts). The requester checks it once within five minutes, then keeps the questions, answers, sources and request details in Activity. No proof bytes or holder name go into that log.

The name comes from the signed-in sample. The handoff trusts that page. Sign-in, affiliation, proximity and Face ID establish no real identity. All openings are public fixtures. Anyone can play either part or match a commitment to its sample.

Yes and No use one-byte codes and equal-size proofs for a given question. Reply size can still reveal omissions. Commitments, signatures and the set digest link presentations. Timing, source and refusals also leak information. No can reveal a lower bound. Defaulting No to off may make omissions suggestive. After a reply, even a decline, the first line for each topic and asker holds for this visit. Reloads, collusion, screenshots and pressure at a counter remain possible.

A real service needs another way to apply, enforceable limits, corrections, expiry, revocation and authenticated requests. Use an independently reviewed, unlinkable proof that also checks the issuer signature and holder key in private.

## Why this proof

[NIST](https://pages.nist.gov/800-63-4/sp800-63c.html#derived-attribute-values) describes answering with a derived fact. An ISO 18013-5 mobile ID’s [age_over_NN](https://developers.google.com/wallet/identity/verify/supported-credential-attributes) settles a precomputed question. A signed 21+ alone cannot settle under 55. Google’s [Longfellow](https://github.com/longfellow-zk/longfellow-zk) can prove claims about signed mdocs, including age. [BBS](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bbs-signatures/) and the [W3C suite](https://www.w3.org/TR/vc-di-bbs/) support unlinkable selective disclosure. An arbitrary comparison needs more. [EUDI’s discussion](https://github.com/eu-digital-identity-wallet/eudi-doc-architecture-and-reference-framework/blob/main/docs/discussion-topics/g-zero-knowledge-proof.md) distinguishes what different parties can link. [Bulletproofs](https://crypto.stanford.edu/bulletproofs/) compress range proofs. Here a larger, linear proof keeps each check small enough to read.
