# Vendor registration: what Login.gov would submit

The wallet step sends an ID from the phone’s wallet along with the passport chip read. Each wallet answers only a registered relying party, and the relying party here would be Login.gov, not this project. These pages prepare what Login.gov would submit and hold. **Nothing has been submitted, no account was created, and neither vendor has seen, approved or agreed to anything.** `[[…]]` marks a field this project cannot fill.

- [Apple: Verify with Wallet in the app](apple.md)
- [Google: Verify with Google Wallet](google.md)

Samsung Wallet is not in this version: it holds U.S. state driver’s licenses, not an ID made from a passport.

Both pages build on the drafts already in [`docs/approvals/`](../../approvals/), which were written for the concept’s readers.

## What both ask for, and what this project can already answer

| Question | Answer |
| --- | --- |
| What the app does | Reads the chip in a passport when the Login.gov website hands off to it, and sends the read to Login.gov. It has no sign-in and keeps nothing |
| Why an ID from the wallet | To tie the person holding the phone to the passport that was read. The wallet tied a face to the passport when the ID was set up |
| Data elements | Given name, family name, date of birth, document number, document expiry. The document number and expiry are what match the wallet ID to the chip read |
| Retention | The app stores nothing (`intentToStore: .willNotStore` on iPhone; `intent_to_retain: false`). `[[LOGIN.GOV’S RETENTION ON THE SERVER]]` |
| Where the answer is opened | On Login.gov’s server. The app passes the encrypted answer through and cannot read it |
| App identifiers | `[[BUNDLE ID]]`, `[[ANDROID PACKAGE]]`, `[[SHA-256 OF THE RELEASE SIGNING CERTIFICATE]]`. This build still carries the concept’s `com.sahillavingia.walletconcept`; a release would have Login.gov’s own |
| Screens of the flow | `.github/pr/production/` in this repo: the website’s page, the app’s read screen with the wallet button (acted in a browser), the return screen |
| Organization, contact, privacy policy, terms | `[[LEGAL ENTITY NAME]]`, `[[NAME, EMAIL]]`, `[[URL]]`, `[[URL]]` |
