# Zero-knowledge age proofs (`mso_mdoc_zk`): what it would take

Not built. Google Wallet can answer an age question with a proof instead of the ID's signed data: the site learns
"over 18" and that a trusted issuer signed an ID saying so, and nothing else, not even the issuer's signature.

## What Google documents (read 2026-12-14)

- The request is the same OpenID4VP request with `format: "mso_mdoc_zk"` and, in `meta`, a `zk_system_type` list.
  Each entry names a system (`longfellow-libzk-v1`), a `circuit_hash`, `num_attributes`, a `version` and two block
  sizes. The circuit hash differs by how many attributes are asked for.
- The answer is checked with Google's open-source `longfellow-zk` library (https://github.com/google/longfellow-zk).

## What the code would need

1. **A verifier that runs where ours does.** `longfellow-zk` is C++. Our checks run in the page and in the app, in
   TypeScript. That means compiling the verifier to WebAssembly for the web and wrapping it natively for iOS and
   Android, or moving this one check to a server. The circuits are large; their size and load time in a page are
   unmeasured.
2. **Circuit files pinned by hash.** The verifier must load exactly the circuits named in the request and refuse
   others.
3. **A different result shape.** `verifyDeviceResponse` reports issuer signature, digests, device signature. A
   proof replaces those with one statement, so the "Checks" list on the screen needs a second form, and the trust
   check becomes "the proof is against a root on our list".
4. **Request and signer support.** `openid4vp.ts` would add the `mso_mdoc_zk` credential beside the plain one;
   `signer/` would need the format added to its policy.
5. **Test vectors.** A sandbox ID pass and Google Wallet in sandbox mode are the only source of real proofs.

## Suggested order

Do the sandbox run first (`google-sandbox-test-plan.md`). Then try `longfellow-zk` compiled to WebAssembly against
one recorded sandbox proof before designing any screen.
