# Apple: Verify with Wallet in the app

Not submitted. Apple has not seen this.

## Who applies

The **Account Holder** of Login.gov’s Apple Developer account. Apple’s request form for this entitlement is open to that role only; nobody on this project can make the request.

## What is requested and created

| Item | What | Who |
| --- | --- | --- |
| Entitlement | `com.apple.developer.in-app-identity-presentment`, requested from Apple, then added to the app identifier and the provisioning profile | Account Holder requests; an admin configures |
| Merchant identifier | Configured in the developer portal; Apple’s page says it never expires and can be the one used for Apple Pay. Passed in `PKIdentityRequest.merchantIdentifier`. The app reads it from `EXPO_PUBLIC_LOGIN_MERCHANT_ID` at build time | Admin, in Certificates, Identifiers & Profiles |
| Key for opening the answer | The answer (`PKIdentityDocument.encryptedData`) is encrypted for the relying party’s server. The private key stays on Login.gov’s server; the app never has it. How the key is registered: `[[AS APPLE’S FORM AND PORTAL REQUIRE]]` | Admin |

## The form

Start from [`docs/approvals/apple-verify-with-wallet-in-app.md`](../../approvals/apple-verify-with-wallet-in-app.md), with these answers changed for this app:

| Question | Answer |
| --- | --- |
| Document types | Photo ID made from a passport (`PKIdentityPhotoIDDescriptor`, iOS 26.0 and later) |
| Data elements | Given name, family name, date of birth, document number, document expiry |
| Retention in the app | None |
| What the app does, and why an ID is needed | As in [the shared answers](README.md) |
| Organization, Account Holder, Team ID, bundle ID, server location, privacy policy | `[[…]]` |

## The button

PassKit provides `PKIdentityButton` with the label “Verify with Apple Wallet”. The app draws its own button with those words and no logo; a release should use Apple’s.

## Not known

- The exact fields of Apple’s current form. The draft follows Apple’s public documentation, not the form itself, which only an Account Holder can open.
- How long Apple’s review takes. Apple’s pages read for this work give no figure.
- Whether a Digital ID made from a passport releases the document number. Matching it to the chip read depends on that.

## Sources

- Apple Developer, [Requesting identity data from a Wallet pass](https://developer.apple.com/documentation/passkit/requesting-identity-data-from-a-wallet-pass)
- Apple Developer, [`PKIdentityAuthorizationController`](https://developer.apple.com/documentation/passkit/pkidentityauthorizationcontroller)
- The iOS 26.5 SDK headers, for `PKIdentityPhotoIDDescriptor` and its elements

## State of the code

`expo/modules/login-device/ios/DigitalID.swift` type-checks against the iOS 26.5 SDK. It has never run: that takes the entitlement, a real iPhone and a Digital ID.
