# Two codes, one Login app

**Unaudited demonstration code.** The people, Cinder Mill grant and agency records are invented. No agency is involved. Cinder Mill decides who qualifies.

## Two scans

Casey’s phone [signs the request](src/verifier/request.ts) with a sample P-256 identity key. Jordan’s phone checks Casey’s name and signature before review. The code carries the purpose, questions, limits, issue and expiry times, a fresh 32-byte nonce and a one-use public key.

Jordan’s phone [makes the proof](src/verifier/proof.ts) and encrypts it to that key with [HPKE](src/online/hpke.ts). The entire signed request is authenticated as associated data. Casey’s phone verifies each issuer signature and proof. It accepts one valid reply within five minutes. A skip omits that credential. Declining encrypts an empty message.

Each phone shows **one static QR code at error correction M**. The messages use binary fields and compressed points. Expo Camera reads text, so [the encoder](src/verifier/qr.ts) uses [Base45](https://www.rfc-editor.org/rfc/rfc9285) in QR alphanumeric mode. Each character pair takes 11 bits. Packed sizes include mode and length, rounded up before padding and error correction.

| Grant run | Proof bytes | Binary bytes | Characters | Packed bytes | QR version |
| --- | ---: | ---: | ---: | ---: | ---: |
| Signed request | — | 194 | 296 | 206 | 10 |
| Three Yes, or two Yes and a No | 672 | 1,010 | 1,520 | 1,047 | 26 |
| Skip income | 544 | 818 | 1,232 | 849 | 23 |
| Decline | — | 49 | 79 | 56 | 4 |

The full reply adds one flag byte, three 32-byte commitments, three 64-byte signatures and 49 encryption bytes. [Tests](src/verifier/qr.test.ts) decode the rendered images and verify all four outcomes.

## What Casey verifies

[Sample issuers](scripts/make_answers.ts) sign [Pedersen commitments](src/verifier/pedersen.ts) `C = rG + vH` offline. G is the [ristretto255](https://www.rfc-editor.org/rfc/rfc9496) base point. H and proof generators use [hash-to-group](https://www.rfc-editor.org/rfc/rfc9380#appendix-B) with distinct labels. Each signature covers the issuer, field, domain, commitment and a common set digest to prevent mixing people’s records. A partial reply includes that 32-byte digest. Casey computes it for a full reply. Issuer keys are discarded after signing.

* **Under T** means proving `T − 1 − v` is in range for Yes or `v − T` for No. Equality gives No. “At least” reverses the answers. The verifier derives both commitments from C. Issuers enforce 8-bit ages on December 13, 2026 and 24-bit whole dollars for 2025 household income, so negative differences cannot wrap into range. Household income differs from adjusted gross income in Records.
* One [aggregate Bulletproof](src/verifier/range.ts) covers both distances. Each has its own power of the challenge z and its own bit weights. Padding has zero weight. The [inner product](https://doc-internal.dalek.rs/bulletproofs/notes/inner_product_proof/index.html) folds 32 positions in five rounds, eight in three for age alone. A Schnorr proof shows the veteran commitment minus the claimed bit times H opens to zero.
* Fiat–Shamir binds both proofs to the signed request, commitments, signatures, answers and omissions. This custom [range proof](https://crypto.stanford.edu/bulletproofs/) has no interoperability or side-channel review.

## What’s acted and what leaks

After loading, two tabs on one origin work offline. **Browser harness** passes [canvas pixels over BroadcastChannel](src/verifier/channel.ts) to the QR decoder. It holds the frame for 1.1 seconds to show what it read. Camera and Face ID are acted. There’s no pairing or server. The [phone path](src/verifier/optics.tsx) uses Expo Camera, local biometrics and temporary screen brightness. It hasn’t run on a device.

The sample request keys and record openings are public. Anyone can play either part. A verified sample name establishes no affiliation. Anyone seeing a request can answer or decline. Jordan’s Activity records what was shown, without confirming receipt. Casey’s keeps the questions, answers, sources and request details.

Commitments, signatures and digests link presentations. Code size can give away a skip or refusal. Timing and sources can leak information. A threshold No reveals a bound and starts switched off. One limit per asker and topic applies after any reply this visit. Reloads, collusion, screenshots and coercion remain possible.

A real service needs private alternatives, enforceable limits, corrections, revocation and reviewed unlinkable proofs covering issuers and holder keys. [NIST](https://pages.nist.gov/800-63-4/sp800-63c.html#derived-attribute-values) describes derived facts. ISO 18013-5’s [age_over_NN](https://developers.google.com/wallet/identity/verify/supported-credential-attributes) for 21 cannot settle under 55. Google’s [Longfellow](https://github.com/longfellow-zk/longfellow-zk) checks age on signed mdocs. [BBS](https://datatracker.ietf.org/doc/draft-irtf-cfrg-bbs-signatures/) and the [W3C suite](https://www.w3.org/TR/vc-di-bbs/) support unlinkable selective disclosure. A chosen threshold needs a comparison too. [EUDI](https://github.com/eu-digital-identity-wallet/eudi-doc-architecture-and-reference-framework/blob/main/docs/discussion-topics/g-zero-knowledge-proof.md) discusses who can link presentations.
