# The chip reader: keep the shared one, or wrap the native libraries

The app reads a passport chip with its own implementation of the protocol in TypeScript (`expo/src/chip/`: BAC, PACE, secure messaging, Chip Authentication, Active Authentication, passive authentication) over a plain NFC transport from `react-native-nfc-manager`. That reader has read a real passport on an iPhone. The alternative is to wrap the two libraries most apps use: NFCPassportReader on iPhone and JMRTD on Android. This page weighs them. Read on 2026-12-15.

## The known gap

The iPhone transport in use cannot poll for a card that answers only to PACE. Core NFC needs a tag reader session started with its PACE polling option (iOS 16 and later) for those, and Apple’s page for it was not read closely enough here to say what else such a session can poll for. U.S. passports answer to the ordinary ISO 14443 poll, so the first launch, which takes U.S. passports only, does not meet the gap. Some newer identity cards and a few passports from other countries would.

## What each choice gives and costs

| | Shared TypeScript reader (today) | NFCPassportReader (Swift) | JMRTD with Bouncy Castle (Android) |
| --- | --- | --- | --- |
| Licence | This repo’s | MIT | LGPL 3 for JMRTD (`org.jmrtd:jmrtd`); Bouncy Castle (`org.bouncycastle:bcprov-jdk18on`) is MIT-style |
| PACE-only cards on iPhone | No, until the transport changes | Yes | Not applicable |
| Large reads such as the portrait | Works, in ordinary-length reads | Works | Works |
| Cryptography | Our own secure messaging over `node-forge` and `@noble` primitives, tested against the ICAO worked examples and an emulated chip | CryptoKit and OpenSSL, which it bundles | Bouncy Castle |
| One codebase, one set of tests | Yes: the same code runs in the test suite, the browser harness and both phones | No: Swift only | No: Kotlin or Java only |
| The nonce-bound Active Authentication the server expects | Built and tested | Would need a change or a fork: the challenge has to come from the caller | JMRTD lets the caller supply the challenge |
| Size | Already in the bundle | Adds OpenSSL to the app | Adds Bouncy Castle |
| Proven on a real passport here | Yes | No | No |
| Export declaration | Its own implementation of standard algorithms, which is why the build declares non-exempt encryption | Bundled OpenSSL: the same answer | Not applicable to Apple |

LGPL in a mobile app obliges the publisher to let a recipient replace the library, which is awkward on a store-distributed Android app and impossible to honour simply on iPhone. That alone argues against JMRTD in a government app without counsel’s review.

## Recommendation

Keep the shared reader for the first launch, and close the PACE gap by changing only the transport when a document that needs it is in scope.

- The first launch is U.S. passports, which the current transport reads.
- The server’s copy check depends on a challenge the caller supplies. The shared reader does that already and is tested for it.
- One reader with one test suite is worth more here than two maintained libraries: the mock, the harness and both phones exercise the same code.
- The gap is in the transport, not the protocol. A second transport in the `login-device` module, a Core NFC tag reader session started with the PACE polling option that hands raw commands and responses to the same TypeScript, would close it without replacing anything. It needs `PACE` added to the `com.apple.developer.nfc.readersession.formats` entitlement and iOS 16.

That transport is **not built in this PR**. It cannot be tried without a PACE-only document and a real phone, and shipping an untried second transport behind a flag would add an entitlement to the first submission for a document type the first launch does not accept. The boundary it would plug into exists: `readOverNfc` in `expo/src/chip/nfc.ts` takes any function that sends a command and returns a response.

If Login.gov would rather not own protocol code, adopting NFCPassportReader on iPhone is the reasonable alternative, with the Active Authentication change above. The module boundary for that is the same function: a native reader would return the security object, the data groups and the signature, and `evidenceFrom` would post them unchanged.

## Android, on paper

Never compiled. If the shared reader is kept, Android needs nothing more than the transport it has. If JMRTD were adopted instead:

```
dependencies {
  implementation("org.jmrtd:jmrtd:0.8.11")
  implementation("net.sf.scuba:scuba-sc-android:0.1.2")
  implementation("org.bouncycastle:bcprov-jdk18on:1.87")
}
```

The version numbers are the latest the registries listed on 2026-12-15. None was compiled. The module would open `IsoDep` from the discovered tag, wrap it in a `CardService`, run PACE with a BAC fallback from the three fields, read the security object and data groups 1, 2, 14 and 15, run Active Authentication with the caller’s eight bytes, and return raw bytes for the server. It would decide nothing on the phone.
