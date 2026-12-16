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

The iPhone build renders PassKit’s `PKIdentityButton` (label “Verify with Apple Wallet”, outlined style for the dark background, corner radius 18 to match the button under it). Apple’s guidelines say not to display it when the device cannot return the requested information, so it is hidden unless `canRequestDocument` returns true and the server advertised the format. Until the entitlement is granted it cannot appear at all.

What that adds to the submission:

| Item | State |
| --- | --- |
| Purpose string `NSIdentityUsageDescription` | Set: “Login uses your ID to check that the passport you scanned is yours.” `[[LOGIN.GOV’S WORDING]]` |
| Entitlement in the app identifier and profile | `[[AFTER APPLE GRANTS IT; THE VALUE IS WHAT APPLE ISSUES]]`. Not written by the config plugin yet |
| Screenshots of the button and Apple’s sheet for review | `[[NONE EXIST: NEEDS THE ENTITLEMENT, A REAL IPHONE AND A DIGITAL ID]]`. The browser pictures show a stand-in, not Apple’s button, and must not be submitted as if they were |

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
