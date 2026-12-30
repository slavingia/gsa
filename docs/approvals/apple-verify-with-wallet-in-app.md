# Verify with Wallet in the app: entitlement request draft

Entitlement: `com.apple.developer.in-app-identity-presentment`, with `com.apple.developer.in-app-identity-presentment.merchant-identifiers`.
The Account Holder requests it from Apple. The code for both sides is written and was run in the simulator: see Code.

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

## Code

- **The app side** is `expo/modules/login-device/ios/DigitalID.swift`: `PKIdentityAuthorizationController`, a
  `PKIdentityPhotoIDDescriptor` with intent not to store, and the request's nonce and merchant ID. It hands back
  `encryptedData` untouched.
- **The server side** is `expo/src/online/apple.ts`: `openAppleIdentity` checks the envelope is `APPLE-HPKE-v1`,
  that it was sealed to this merchant key (`pkRHash`) and for this request (`infoHash`), opens it with HPKE
  (P-256, HKDF-SHA256, AES-128-GCM, the SessionTranscript as `info`), and returns the DeviceResponse and the
  SessionTranscript for the same `verifyDeviceResponse` the other paths use. The SessionTranscript is
  `[null, null, ["AppleIdentityPresentment_1.0", nonce, merchant ID, team ID, SHA-256 of the key's point]]`, from
  the README in Apple's sample (https://developer.apple.com/sample-code/wallet/identity_verification_sample.zip).
- `src/online/apple.test.ts` round-trips it and, with `APPLE_IDENTITY_SAMPLE` set to that sample unzipped outside
  the repository, opens Apple's Digital ID answer and passes every check, issuer signature and device signature
  included. The sample is Apple's and is not committed.

## What ran, 2026-12-30

In the iOS 27.2 simulator, a small test app with the entitlement asked `requestDocument` for a driver's license and
for a photo ID, and a UI test confirmed Wallet's sheet ("Simulated Driver's License", "Confirm with Passcode").
Both answers opened with Apple's simulator key, gave the transcript above, and read as `org.iso.18013.5.1.mDL`
(Kelly Garcia) and `org.iso.23220.photoid.1` (Jane Doe). The simulator's answers carry zeroes for signatures and no
issuer certificate, as Apple's README says, so only the sample checks the signatures.

Not run: a real ID, a device, or a merchant ID of ours. Without the entitlement Apple grants, a device build cannot
call it, so the TestFlight build does not offer it. The exact `document-types` name Apple grants for a photo ID was
not confirmed: the simulator accepted a list of candidate names together but none alone in a quick pass.
