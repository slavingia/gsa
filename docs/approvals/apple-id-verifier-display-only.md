# Apple ID Verifier, Display Only

No request to Apple is needed for this one. The capability is "ID Verifier - Display Only", entitlement
`com.apple.developer.proximity-reader.identity.display` (Boolean).

The code was written against Apple's ProximityReader documentation as read on 2026-12-14. On 2026-12-29 it was
compiled into America with Xcode 27.2, signed with the entitlement and installed on an iPhone 16 Pro, where the app
started. On 2026-12-30 a UI test on that phone tapped **Check an age in person** → **Check for 21 or over**: Apple's
ID Verifier sheet opened, showed its terms, registered with the Apple Account and reached "Hold Here to Present".
**No ID has been read yet**, so the outcome words in `outcome.ts` are still unchecked.

| Piece | Where |
| --- | --- |
| Swift module: `MobileDocumentReader().prepare()`, then `requestDocument(MobileDriversLicenseDisplayRequest(elements: [.ageAtLeast(21)], options: .init(validationMode: .confirm)))` | `expo/modules/id-verifier/ios/IdVerifierModule.swift` |
| Entitlement, added only when asked for | `expo/plugins/with-id-verifier.js` |
| Screen, offered on Account under Readers on iOS only | `expo/login/app/id-verifier.tsx` |
| What the app is told: approved, rejected, or no decision | `expo/src/verifier/outcome.ts` |

## Steps

1. developer.apple.com → Certificates, Identifiers & Profiles → Identifiers → the app's bundle ID → tick
   **ID Verifier - Display Only** → Save. Regenerate the provisioning profile.
2. In `expo/`: `ID_VERIFIER_DISPLAY=1 npx expo prebuild -p ios --clean`, then build to an iPhone with iOS 17 or
   later, region set to the United States. Without `ID_VERIFIER_DISPLAY=1` the entitlement is left out, so builds
   for people without the capability still sign.
3. Open the app → person icon → **Check an age in person** → **Check for 21 or over**.
4. Run the tests in `device-test-script.md`, section B.

## What may need fixing on first compile

- `response.validationOutcome` is turned into a word with `String(describing:)`, because Apple's page for the
  outcome's cases would not load. If the cases are not named something containing "approv" or "reject", change
  `outcomeOf` in `expo/src/verifier/outcome.ts`.
- `AsyncFunction` with an `async` closure needs a recent `expo-modules-core`; SDK 58 has it.
- The podspec weak-links ProximityReader so the app still launches on iOS 15 and 16.
