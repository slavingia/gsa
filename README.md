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

Press `w` for the browser, or open it in Expo Go or a simulator. So far it has only been run in a browser: the iOS and Android builds are untested. The round button at the top right of the wallet switches between three sample people and turns sound and haptics off.

On a short screen, such as a phone browser with its bars showing, inner screens move their title into the top bar so the fullest ones still fit.

After changing the app, run `npm run lint`, `npm run typecheck` and `npm run export:web` in `expo/` and commit the new `prototype/` with your change. `python3 scripts/check_web.py` taps and drags through the web build and reports errors.

## The passport chip reader

`expo/src/chip/` is a working reader for the chip in a passport, written to ICAO Doc 9303. It derives the access keys from the photo page, runs Basic Access Control, reads the files over secure messaging, and checks the country's signature on them (passive authentication). `npm test` in `expo/` checks it against the worked example in the standard and against a sample chip, including a changed file, a changed signature, an untrusted signer and a reply altered on the way.

The prototype reads a sample chip in software, so the step works in a browser. No browser can reach a real passport's chip, and neither can a simulator: that takes a phone's NFC radio in a native build. The reader only needs a function that sends a command and returns the answer, so the radio can be handed to it without changing it. That part is not built or tested here. Two limits to know: it checks RSA signatures with PKCS #1 v1.5 padding, not RSA-PSS or ECDSA, and it opens chips with Basic Access Control, not PACE.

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
