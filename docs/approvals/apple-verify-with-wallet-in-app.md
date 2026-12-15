# Verify with Wallet in the app: entitlement request draft

Entitlement: `com.apple.developer.in-app-identity-presentment`. The Account Holder requests it from Apple. No code
for it is written: the app asks through the browser's Digital Credentials API, which a native build does not have.

| Question | Answer |
| --- | --- |
| Organization | `[[LEGAL ENTITY NAME]]` |
| Account Holder | `[[NAME, EMAIL]]` |
| Team ID and bundle ID | `[[TEAM ID]]`, `[[BUNDLE ID]]` |
| What the app does | `[[ONE PARAGRAPH: WHO USES IT AND WHAT THE ID IS CHECKED FOR]]` |
| Why an ID is needed | `[[THE LEGAL OR PROGRAM REQUIREMENT]]` |
| Document types | Driver's license or state ID |
| Data elements | `[[THE SMALLEST SET, AS IN apple-verify-with-wallet-web.md]]` |
| Retention | None in the code as written. `[[THE REAL SERVICE'S ANSWER]]` |
| Where the response is decrypted | On a server the organization runs. Apple's in-app flow encrypts the response to a key whose private half must not be in the app: `[[WHERE THAT SERVER IS]]` |
| Merchant ID or encryption certificate Apple asks for | `[[AS APPLE'S FORM REQUIRES]]` |
| Privacy policy URL | `[[URL]]` |

## Code this would need afterwards

A native module calling PassKit's identity request (`PKIdentityAuthorizationController`), a server route that
decrypts the response, and the same `verifyDeviceResponse` the other paths use. Not started.
