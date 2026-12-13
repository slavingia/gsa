# A wallet for Login.gov

A design concept for holding verified credentials, relationships and statuses in Login.gov, and proving them to anyone you choose.

This is a personal concept by Sahil Lavingia. It is not an official Login.gov or GSA product, website or plan. All personal details, records and codes are samples, and the codes do not scan.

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

Press `w` for the browser, or open it in Expo Go or a simulator. So far it has only been run in a browser: the iOS and Android builds are untested. Press your initials at the top right of the wallet to switch between sample people or change the sound and haptic settings.

On a short screen, such as a phone browser with its bars showing, inner screens move their title into the top bar so the fullest ones still fit.

After changing the app, run `npm run lint`, `npm run typecheck` and `npm run export:web` in `expo/` and commit the new `prototype/` with your change. Then run `python3 scripts/check_web.py`. It taps and drags through the web build as both people. The [script](expo/scripts/check_web.py) lists the commands to install Playwright and Chromium.

The sounds are synthesized by `expo/scripts/make_sfx.py`. Edit a recipe there and run `npm run sfx` to regenerate them.

## A five-minute demo

1. Open the prototype. The verified card drops in, the seal lands, and the cards rise out of the pocket. To see it again, press the round button and choose "Replay the opening".
2. Drag a tucked card. It comes out of the pocket with its face showing, follows your finger and throws a wider shadow, and the others make room. Let go over the pocket to tuck it in somewhere else. Carry it up out of the pocket and let go to open it. Every card opens. To reorder without dragging, press your initials, choose "Arrange cards" and use the arrows.
3. Tap the driver's license. Switch between Age, Driving and Whole card and watch what a checker would see change. Press "Show a code", then "See what they see" for the other side of it. Press Done to return to the license. The passport works the same way.
4. Press the round button at the top right of the license and add it to Apple Wallet. Press Done. A green dot marks the button. The state DMV issued the copy. You can take it back in Activity.
5. Back in Wallet, press the big card and move your finger. It leans toward the touch. Tap it to see a current address kept apart from the one on the ID. Press "Change your current address", send the letter, then confirm it.
6. Go back and tap Family. Press Claim on Mia's Trump Account and approve. Each agency answers in turn, the seal lands, and the account turns Active. Press "Add a child" and agree to check the records. Three agencies answer and two agree. Add Leo to Family, press "See your family" and go back to Wallet.
7. Tap Tax refund. In this sample the IRS owes Jordan $1,284. Look at the Verified payee card, choose savings at Wells Fargo and approve. Watch the IRS, Treasury’s Fiscal Service and the bank answer in turn. Tap Done and open the card again for the receipt. Go back and open Activity to see the deposit.
8. From Wallet, press "Add a credential or relationship", then "A card from an agency". The Park Service has a free pass for a veteran. Add it, go back, and watch it come up in the pocket and catch the light.
9. Open Share. Answer the tax preparer's request and leave the optional record off. In Activity, check what you shared, end the tax preparer's access and try Undo.
10. From Wallet, press "Add a credential or relationship", then "Someone to act for you". Choose what Alex may do and for how long. Ask Alex to accept. In this example Alex accepts right away. Press Done.
11. Press your initials in Wallet and switch to Casey Morgan. Close Account. Casey has a $640 refund to try and no Family card until you add a child. Tap the Common Access Card, show it at a checkpoint, press Done and share the traveler number with an airline.
12. Return to Wallet and press your initials. “Start this wallet over” restores the current person’s cards, requests and activity, including the unclaimed refund. Sound and haptic settings stay as you set them.

Nothing in the prototype asks you to type. Where a real version would ask for a child’s details, an address or a bank account, it shows samples. The accounts and their eligibility are made up. No money moves.

The two bank icons are local copies of the [Chase icon](https://www.chase.com/etc/designs/chase-ux/favicon-120.png) and [Wells Fargo icon](https://www17.wellsfargomedia.com/assets/images/icons/icon-normal_128x128.png) from their websites. Their use here does not imply endorsement. Larkspur Row Bank is invented.
