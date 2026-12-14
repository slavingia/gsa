# Working in this repo

This repo is a static page (`index.html`) with its images, textures and fonts under `assets/`, and a clickable prototype of the same concept. GitHub Pages serves it at https://slavingia.github.io/gsa/. It is a personal design concept, not an official Login.gov or GSA product. Keep the "Concept, sample data" mark on every screen image.

## The Expo prototype

- `expo/` is the app (Expo Router, routes in `expo/src/app/`). `prototype/` is its web build, committed so GitHub Pages serves it at `/gsa/prototype/`.
- After changing anything in `expo/`, run `npm run lint`, `npm run typecheck` and `npm run export:web` there, and commit the new `prototype/` with it. Then run `python3 scripts/check_web.py`: it taps and drags through the web build as each sample person, and fails on a console error, a failed request, or a card that ends up in the wrong place.
- The app keeps the "Concept, sample data" mark on every screen. Do not add fields that ask for real personal details such as a Social Security number, a password or a sign-in code. Nothing in the app is typed: where a real version would ask for something, show a sample and say so, as the screens for adding a child and changing an address do.
- There are no dead ends. Every card opens, and every button and every row with a chevron leads somewhere. If a step cannot be built yet, leave its button out instead of having it say so.
- Use only sample names and records. The sample people, their cards and their records are in `expo/src/data.ts`.

### How the app is put together

- Every screen is a `Screen` (`expo/src/components/screen.tsx`). It draws the denim interior, the concept mark, the top bar and the pocket. It also handles short screens: under 800 points of usable height, an inner screen moves its title into the bar and its hint line into the scrolling content. Look at a new screen at 390 by 664, the size of a phone browser, as well as at 390 by 844.
- Keep the hint line above the pocket to one line, about 50 characters. Keep one button in the pocket where you can: a second one takes a row away from the content above it.
- Anything you can press is a `Tap` or a `Button` (`motion.tsx`, `glass.tsx`), not a bare `Pressable`, so it gives under the finger and answers with a sound and a haptic.
- Springs, sounds and haptics come from `expo/src/feel/`. Use a `SPRING` preset and `feel(sound, haptic)` rather than new numbers. The Account screen has a switch for sound and one for haptics, and `feel` obeys them.
- Animate with Reanimated shared values. Write them with `.set()`: the lint rules reject assigning to `.value`. Leave out `entering` and `exiting` layout animations: they cannot be stepped with a fake clock, which is how the motion is filmed and checked.
- The cards tucked in the pocket are in `stack.tsx`. A tap opens one. A drag picks it up: it follows the finger, the others make room, and it tucks in where it is dropped or opens if it is carried out of the pocket. Their order is `order` in the store, so the card edges on other screens follow it. What a card shows on its face is in `expo/src/data.ts`, and `useCard` in the store fills in what depends on the person, such as how many children the Family card counts.
- The wallet draws the cards that are in `order`. To add one, put it on the end of `order` and name it in `fresh` (see `addPass` and `addChild` in the store). When the wallet is back in view it opens again with the new card in the pocket, and that card catches the light once.
- A card whose holder chooses how much to show is a `DiscloseScreen` (`disclose.tsx`): the license, the passport and the parks pass. Give it the amounts as a list of `Mode`s. Each has the rows the holder reads, the lines the checker reads, and what stays in the wallet.
- A code goes on screen through `show()` in the store, which also logs the showing in Activity. The code screen (`present.tsx`) and the checker's side of it (`check.tsx`) read it with `useShowing()`. Do not pass what is shown in the address of the screen.
- A request from an agency or app is a `RequestScreen` (`request.tsx`). List it in the person's `asks` in `data.ts`, and it shows on the Share tab until it is answered. An item marked `optional` can stay off and the request still goes through.
- A sample person with `itin` in `data.ts` has no Social Security number and starts signed in, not verified (`verified` in the store). The wallet then shows a card with no seal and one thing to do. `verifyItin` verifies them and adds the Taxpayer ID card. A screen that needs a verified person reads `verified` and leads to `/itin` when it is false, as the IRS request does.
- `expo/src/chip/` is a working reader for passport chips (ICAO Doc 9303: PACE and Basic Access Control, 3DES and AES secure messaging, reading files, passive authentication against the German Master List in `masterlist.ts`, which `npm run masterlist` downloads and checks). It is given a function that sends a command to a chip, so it runs the same against the NFC radio or the sample chip in `emulator.ts`. The prototype's story reads the sample chip (`readSample`), whose files are written by `npm run chip`. `npm test` checks the reader against the worked example in the standard, against the sample chip, and against security objects that OpenSSL signed in each signature scheme (`npm run fixtures`).
- Five screens, reached from Readers on Account, are the exception to "nothing is typed" and "sample data only", because each can read a real ID: `chip.tsx` (a passport chip), `mobile-id.tsx` (a mobile license from the phone's wallet, online), `nearby.tsx` (a mobile license on another phone, in person), `piv.tsx` (a PIV card or CAC) and `license-scan.tsx` (the barcode on a license). The passport screen asks for the passport number, birth date and expiry date printed on a real photo page, because they are the key to the chip (`chip/nfc.ts`). What any of them reads stays in that screen's state: it is not stored, logged or sent, and the mark at the top changes to say the read is real. Where the real reader is missing (no NFC, Bluetooth, camera or wallet, as in a browser or a simulator), the same screen reads a sample and asks for nothing. Keep it that way: no other screen may take or show real details.
- The mobile ID code is in `expo/src/mdoc/` (checking a response against the trust lists; the sample issuers and holders), `expo/src/online/` (asking the wallet through the browser's Digital Credentials API) and `expo/src/nearby/` (ISO 18013-5 over QR and Bluetooth). Both readers hand the response and its SessionTranscript to `verifyDeviceResponse` with `TRUST_LISTS`. Never commit AAMVA's list (see README).
- `expo/src/piv/` reads a PIV card or CAC as a federal badge reader does (PKI-CAK, NIST SP 800-116): the CHUID, the Card Authentication certificate, and a signature over a fresh challenge from the Card Authentication key, which needs no PIN. Never add a step that asks for or sends a card's PIN: a wrong one counts toward locking a real card. The Federal PKI CAs are in `fpki.ts` (`npm run fpki` crawls them from the Federal Common Policy CA G2, pinned by its fingerprint); the sample card is written by `npm run piv` and answered by `softcard.ts`. Revocation is not checked, because asking the issuer's OCSP server would send which card was read.
- `ios/` and `android/` are generated (`npx expo prebuild`) and not committed. The NFC library needs a native build, so the app no longer runs in Expo Go.
- Sources that answer one after another, as in the records check for a child and the check for cards, use `useAnswers` and `Answers` in `checks.tsx`.
- A card can be copied into the wallet that came with the phone (`phone-wallet.tsx`). The round button at the top right of a card's screen is `ToPhone` in `phone.tsx`. The agency in the card's `from` issues the copy, the copy is logged as a share that is still active, and ending it in Activity takes it back. The Family card is left out, because it holds the children's cards.
- Name Apple Wallet, Google Wallet and Samsung Wallet in words only. Do not draw their logos or their "Add to" badges.
- The steps of a flow replace one another (`router.replace`), and the last one goes back. That way Close or Done always lands on the screen the flow started from, whichever of several ways led into it.
- Gestures use `react-native-gesture-handler` hooks with `runOnJS: true`, so a callback can play a sound or open a screen. Write the hook's config as one object literal with no spread in it: the build rewrites that object and stops on a spread.
- A full-size card leans under a finger (`FullCard` in `cards.tsx`). In content that scrolls it keeps `tilt="side"`, which leaves up and down to the page. In a browser that only works because `touchAction` is also passed in the gesture's own config: this version of the gesture library drops the copy given to the detector. Keep both until the library is upgraded, and check with a touch screen, not a mouse.
- The sounds are synthesized by `expo/scripts/make_sfx.py` (`npm run sfx`). Change a recipe there instead of editing a WAV by hand.
- `asyncRoutes` is off in `app.json`. With it on, the web build fetches each screen's code on the first visit and shows a blank frame in the middle of the move.
- Textures go through `Texture` (`texture.tsx`, `texture.web.tsx`). On the web, an image background set to repeat draws its tile once and stops.

## Pull requests

Any PR that changes how a screen or the page looks puts before and after screenshots in the PR description itself, not only in the diff.

- Show each changed screen as a pair: before on the left, after on the right.
- Mark screens that did not exist before as new, and show them alone.
- Use images already in the repo, pinned to a commit so they never change:
  `https://github.com/slavingia/gsa/raw/<full commit SHA>/assets/screens/<name>.webp`.
  Before uses the base commit, after uses a commit on the PR branch. This form of address is the one that loads while the repo is private.
- Put them in an HTML table with `width="260"` on each image so two fit side by side.
- If a later push changes a screen again, update the after image in the description.
- Pictures made only for the PR, such as a crop of the page, go under `.github/pr/<PR number>/` and are pinned the same way.
- A still cannot show motion. A PR that changes how something moves also shows a short clip of that moment, as a GIF under `.github/pr/<PR number>/`.
- This repo began in another GitHub account, which no longer exists, and pull request numbers started again at 1 here. `.github/pr/old-repo/` holds the pictures from the pull requests there.
