# A wallet for Login.gov

A design concept for holding verified credentials, relationships and statuses in Login.gov, and proving them to anyone you choose.

This is a personal concept by Sahil Lavingia. It is not an official Login.gov or GSA product, website or plan. Every name, record and code shown is a sample, and the codes do not scan.

- The write-up: https://slavingia.github.io/gsa/
- The clickable prototype: https://slavingia.github.io/gsa/prototype/

## What is here

- `index.html` and `assets/` are the write-up. Public Sans is used under the SIL Open Font License (`assets/fonts/LICENSE.txt`).
- `expo/` is the prototype, an Expo Router app with motion, sound and haptics.
- `prototype/` is the prototype's web build, committed so GitHub Pages can serve it.

## Running the prototype

```
cd expo
npm install
npx expo start
```

Press `w` for the browser. On a phone or a simulator it needs a native build (`npx expo run:ios` or `run:android`), because the NFC library is not in Expo Go. It has been run in a browser and in an iOS simulator. The Android build is untested. Set `EXPO_PUBLIC_START_AT` to a route such as `/chip?read=sample` when building, and the app opens on that screen. The round button at the top right of the wallet switches between three sample people and turns sound and haptics off.

On a short screen, such as a phone browser with its bars showing, inner screens move their title into the top bar so the fullest ones still fit.

After changing the app, run `npm run lint`, `npm run typecheck` and `npm run export:web` in `expo/` and commit the new `prototype/` with your change. `python3 scripts/check_web.py` taps and drags through the web build and reports errors.

## The passport chip reader

`expo/src/chip/` is a working reader for the chip in a passport, written to ICAO Doc 9303. It derives the access keys from the photo page, opens the chip with PACE when the chip offers it and with Basic Access Control when it does not, reads the files over secure messaging, and checks the country's signature on them (passive authentication) against the country signing certificates in the German Master List. `npm test` in `expo/` checks it against the worked example in the standard and against a sample chip, including a changed file, a changed signature, an untrusted signer and a reply altered on the way.

The prototype's story reads a sample chip in software, so the step works in a browser. No browser can reach a real passport's chip, and neither can a simulator: that takes a phone's NFC radio in a native build.

"Read a passport chip" on the Account screen is the reader on its own. In a browser or a simulator it reads the sample chip. In a native build on a phone with NFC it reads a real passport: type the passport number, date of birth and date of expiry from the photo page, which are the key to the chip, and hold the phone to the passport. What it reads is shown on that screen and nowhere else. It is not saved or sent.

To put it on an iPhone, connect the phone and run this in `expo/`. It needs an Apple developer team that has the NFC Tag Reading capability:

```
npx expo prebuild -p ios
npx expo run:ios --device --configuration Release
```

What has and has not been checked:

- The native iOS build was run in a simulator, where the story's passport step and the reader screen both read the sample chip correctly. A simulator has no NFC.
- The reader is checked against the standard's worked example, a sample chip, and security objects signed by OpenSSL with RSA (PKCS #1 v1.5), RSA-PSS and ECDSA over NIST and Brainpool curves.
- It has not been run against a real passport. The radio code in `expo/src/chip/nfc.ts` is checked only through a stand-in for the radio.
- PACE (ECDH with the generic mapping and AES, on the standard NIST and Brainpool curves) is checked command by command against the worked example in Doc 9303 Part 11, Appendix G.1, and by reading the sample chip over each protocol and curve. It has not been run against a real chip. Chips that offer only the integrated mapping, Chip Authentication Mapping or classic Diffie-Hellman PACE fall back to Basic Access Control.
- For a real passport, the document signer must have been issued by a country signing certificate of the issuing state in the German Master List, which the BSI publishes. `npm run masterlist` downloads it again, checks its signature, and rewrites `expo/src/chip/masterlist.ts`. The bundled copy is the one dated in that file. Certificate revocation lists are not checked.
- Reads past 32 KB in one file use a different command, which is checked only against the sample chip.

## Checking a mobile ID

`expo/src/mdoc/` checks a mobile driver's license as ISO/IEC 18013-5 describes it. `verifyDeviceResponse` takes the response a phone sent and the session it answered, and checks the issuer's signature, each detail against the digest the issuer signed, the dates, the issuer's certificate against a trust list, and the phone's own signature or MAC over the session. It reports each check, so a screen can say which one failed.

The prototype's sample people hold sample licenses: Jordan's from a sample Ohio issuer and Casey's from a sample Texas one. Ana has none. `npm run mdoc` writes their keys. `npm test` checks the sample licenses, each way of cheating (a changed detail, a changed signature, an untrusted issuer, an expired license, a response made for another session or by another phone), and the worked example in Annex D of the standard, whose issuer signature, digests and MAC all check.

AAMVA publishes the list of states whose mobile licenses it vouches for (its Verified Issuer Certificate Authority List, at https://vical.dts.aamva.org). Its terms do not allow republishing the list or fetching it with automated tools, so this repo does not include it, nothing here downloads it, and the web build trusts only the sample issuers. To check real licenses in a local build, download the list yourself and run `npm run vical -- <file>` (add AAMVA's root and intermediate certificates to check the chain). It checks the list's signature and writes `expo/src/mdoc/vical.local.ts`, which git ignores and the app loads only when it is there.

The sounds are synthesized by `expo/scripts/make_sfx.py`. Edit a recipe there and run `npm run sfx` to regenerate them.

## A five-minute demo

1. Open the prototype. The verified card drops in, the seal lands, and the cards rise out of the pocket. To see it again, press the round button and choose "Replay the opening".
2. Drag a tucked card. It comes out of the pocket with its face showing, follows your finger and throws a wider shadow, and the others make room. Let go over the pocket to tuck it in somewhere else. Carry it up out of the pocket and let go to open it. Every card opens.
3. Tap the driver's license. Switch between Age, Driving and Whole card and watch what a checker would see change. Press "Show a code", then "See what they see" for the other side of it. The passport works the same way.
4. Press the round button at the top right of the license and add it to Apple Wallet. The State DMV issues the copy, a green dot marks the button, and the copy is listed in Activity, where you can take it back.
5. Press the big card and move your finger: it leans toward the touch. Tap it to see a current address kept apart from the one on the ID. Press "Change your current address", send the letter, then confirm it.
6. Back in the wallet, tap Family. One card holds both children. Press Claim on Mia's Trump Account and approve: each agency answers in turn, the seal lands, and the account turns Active. Then press "Add a child": three agencies are asked, two agree, and Leo joins the card.
7. Press "Add a credential or relationship", then "A card from an agency". Each agency answers, and the Park Service has a free pass for a veteran. Add it, go back, and watch it come up in the pocket and catch the light.
8. Open Share. Answer the tax preparer's request and leave the optional record off. Then open Activity: everything you did is logged, and the tax preparer's access can be ended and brought back.
9. Press "Add a credential or relationship", then "Someone to act for you". Choose what Alex may do and for how long, and send.
10. Press the round button and switch to Casey Morgan. Tap the Common Access Card, show it at a checkpoint, then share the traveler number with an airline. Casey has no Family card until you add a child.
11. Switch to Ana Lima, who files taxes with an ITIN and has no Social Security number. She is signed in and not verified. Press "Verify without an SSN": the passport's chip is read, her face is matched to the photo on it, and the IRS confirms the ITIN is hers. Then answer the IRS on the Share tab to open her online account.
12. "Start this wallet over" on the same screen puts a person's wallet back the way it began.

Nothing in the prototype asks you to type. Where a real version would ask for a child's details or a new address, it shows a sample.
