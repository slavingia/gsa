# Approvals: what to send Apple, Google and AAMVA

Everything here is a draft. **Nothing has been submitted, no account was created and no message was sent.** Nothing
here means Apple, Google, AAMVA, any state, GSA or Login.gov has agreed to anything.

Blanks only the applicant can fill are written `[[LIKE THIS]]`. Search for `[[` before sending anything. No legal
citation in these files was invented: each one is a blank.

| File | What it is | Who acts |
| --- | --- | --- |
| [apple-id-verifier-display-only.md](apple-id-verifier-display-only.md) | Turn on the capability and build the iPhone reader screen | You, in the Apple Developer portal and Xcode. No request to Apple. |
| [apple-id-verifier-data-transfer.md](apple-id-verifier-data-transfer.md) | Request text for the Data Transfer entitlement | Account Holder |
| [apple-business-brand.md](apple-business-brand.md) | Apple Business Register brand, for a name on the reader sheet | Whoever administers the organization's Apple Business account |
| [apple-verify-with-wallet-web.md](apple-verify-with-wallet-web.md) | Verify with Wallet on the web: form answers, DNS TXT steps, CSR | Same, plus whoever controls DNS |
| [apple-verify-with-wallet-in-app.md](apple-verify-with-wallet-in-app.md) | Entitlement request for asking Apple Wallet from inside the app | Account Holder |
| [google-sandbox-test-plan.md](google-sandbox-test-plan.md) | Sandbox end to end with two Android phones and the Utopia test issuer. No approval needed. | You, with two phones |
| [google-video-shot-list.md](google-video-shot-list.md) | The video Google's onboarding form asks for | You, after the sandbox run |
| [google-relying-party-onboarding.md](google-relying-party-onboarding.md) | Relying Party Onboarding Form answers and CSR | You. Submitting accepts Google's RP Terms of Service. |
| [aamva-message.md](aamva-message.md) | A question to AAMVA about fetching and bundling its list | You |
| [device-test-script.md](device-test-script.md) | Exact taps for the tests that need real phones, and what to write down | You, with phones |
| [zero-knowledge-age-proofs.md](zero-knowledge-age-proofs.md) | What verifying `mso_mdoc_zk` would take | Nobody yet |
| [make-csr.sh](make-csr.sh) | Makes a P-256 key and CSR in a folder outside the repository | You |

## Decisions only you can make

1. **Legal entity and Account Holder.** Apple's and Google's forms are filled in by an organization. The bundle ID
   today is `com.sahillavingia.walletconcept`, a personal one. Which organization applies decides every blank below.
2. **Domain.** Apple verifies a domain by DNS and puts it in the certificate. The prototype is served from
   `slavingia.github.io/gsa/prototype`, where you cannot add a TXT record. A domain you control is needed.
3. **Where the signer runs and who holds the keys.** `signer/` is ready to run anywhere Node 22 runs. It must be on
   HTTPS, list the site's origin in `READER_ORIGINS`, and read keys from a place only it can read.
4. **Legal basis.** Apple's Data Transfer request asks for the law that requires checking each data element. A
   design concept has none. See the note at the top of that file.

## Order

1. Display Only (no approval): tick the capability, build, run on an iPhone.
2. Google sandbox (no approval): two Android phones, the sandbox test key in the signer, the Utopia root loaded
   with `npm run iaca -- --sandbox`.
3. Device tests in `device-test-script.md`.
4. Decide the four things above.
5. Apple Business brand, then the web request and CSR; Google onboarding form with the sandbox video; AAMVA message.
6. Data Transfer and in-app Verify with Wallet requests, once there is a legal basis to cite.
