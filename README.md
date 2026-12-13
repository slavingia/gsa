# A wallet for Login.gov

A wallet for the credentials you carry and the records agencies keep about you. Pull a copy for yourself or send the details you choose to another office. Login.gov would verify who you are without keeping the records.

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

After changing the app, run `npm run lint`, `npm run typecheck`, `npm run export:web` and `python3 scripts/check_web.py` in `expo/`. Commit the new `prototype/` with your change. The check taps and drags through the web build as both people, including each pull, the sharing choices, requests, corrections, refusals and later address updates. The [script](expo/scripts/check_web.py) lists the commands to install Playwright and Chromium.

The sounds are synthesized by `expo/scripts/make_sfx.py`. Edit a recipe there and run `npm run sfx` to regenerate them.

## A five-minute demo

Start with Jordan Rivera. Use Back to return to the previous screen. All the names, addresses, decisions and dates are samples. Nothing asks you to type.

1. Open **Records**. Jordan has records at 28 offices, grouped by topic. Open **Social Security** and press **Pull a copy**. Login.gov checks who you are. Social Security answers. Read three years of earnings and the names of the two children listed. You can stop here. Only your wallet gets the document.
2. Press **Choose where to send**, then **IRS**. Check the name and choose one earnings year. Try 2024, then switch back to 2025. Turn on **Family link** to include Sam and Mia. The earlier years stay in the wallet. Switch from **Once** to **Ongoing**, read what that allows and approve. Watch Social Security, your wallet and the IRS answer in order.
3. Press **Done**, go back and open **Activity**. Use **See details** to check exactly what went to the IRS. Press **End** on that share. Try **Undo**, then end it again. Ending stops future updates. The recipient keeps what it already received.
4. In **Wallet**, tap **Addresses differ**. The IRS and VA still use the old mailing address. Pull the Postal Service copy, review both updates and approve once. Tap **Done** for the comparison. Tap **Done** again to see the change in Wallet. Jordan’s printed license stays the same.
5. Open **Share**. Veterans Affairs asks for service dates from Defense. Check the fields and approve once or decline. Look in **Activity** for the decision. You can also start the same exchange from **Records** under **Military service**.
6. In **Wallet**, press the initials, choose **Casey Morgan** and close Account. Open **Names differ**. Pull the Social Security copy, turn off Education and approve a name update for the IRS. Education still has the old name. Casey has 13 offices in Records, a different service record and no family link at the start.
7. Press the initials in **Wallet** and choose **Start this wallet over**. It restores this person’s files, copies, requests, cards, shares and activity, including the unclaimed refund. Sound and haptic settings stay as you set them. Switching people also starts fresh.

## Other records to try

Use Jordan for these examples. Start over between them.

- **Records → Documents** holds your copies. Press the round information button on a copy to see the source, who can receive it and how you’d get it today. Pull an IRS copy first, update the address from USPS and return to the saved IRS document. The previous copy stays as it was until you pull a new one.
- Open **Addresses differ** and pull the USPS copy. Press **Review both updates**, choose **Ongoing** and approve. End only **USPS to IRS** in Activity. Open **Verified person** in Wallet and press **Change your current address**. Choose Queens, send the letter, then confirm with the letter. Press **Update mail forwarding**. Before you approve, see who still gets an update. Afterward, check that Activity has an automatic receipt for VA alone.
- After approving ongoing sharing from SSA to the IRS, add Leo through the Family card. See which names were in the original receipt in Activity. The earlier approval doesn’t include Leo. Pull a new SSA copy and choose the family link again to send it.
- **Income and work** has IRS income evidence for a one-time student aid review. **Health and support** has Medicare coverage without the claims. **Military service** has Jordan’s VA rating without any diagnoses.
- **Identity and addresses** has three limits to try. Pull the DMV record. Once the mailing addresses or names agree, **Dates differ** in Wallet opens the conflicting birth dates. Ask the DMV to check its file. **Date in review** keeps the original visible. Try sending a Postal Service forwarding order to the DMV as proof of residence. Pull a Census age search and see why the IRS can’t inspect confidential household answers.
- See the [agency guide in the write-up](index.html#agency-guide) for current ways to get your own records. The wallet connections are proposals. The prototype keeps state in memory, contacts no agency and sends no records.

## More to try in the wallet

Start with Jordan Rivera again.

1. Open the prototype. The verified card drops in, the seal lands, and the cards rise out of the pocket. To see it again, press the round button and choose "Replay the opening".
2. Drag a tucked card. It comes out of the pocket with its face showing, follows your finger and throws a wider shadow, and the others make room. Let go over the pocket to tuck it in somewhere else. Carry it up out of the pocket and let go to open it. Every card opens. To reorder without dragging, press your initials, choose "Arrange cards" and use the arrows.
3. Tap the driver's license. Switch between Age, Driving and Whole card and watch what a checker would see change. Press "Show a code", then "See what they see" for the other side of it. Press Done to return to the license. The passport works the same way.
4. Press the round button at the top right of the license and add it to Apple Wallet. Press Done. A green dot marks the button. The state DMV issued the copy. You can take it back in Activity.
5. Back in Wallet, press the big card and move your finger. It leans toward the touch. Tap it to see a current address kept apart from the one on the ID. Press "Change your current address", send the letter, then confirm it.
6. Go back and tap Family. Press Claim on Mia's Trump Account and approve. Each agency answers in turn, the seal lands, and the account turns Active. Press "Add a child" and agree to check the records. Three agencies answer and two agree. Add Leo to Family, press "See your family" and go back to Wallet.
7. Tap Tax refund. In this sample the IRS owes Jordan $1,284. Look at the Verified payee card, choose savings at Wells Fargo and approve. Watch the IRS, Treasury’s Fiscal Service and the bank answer in turn. Tap Done and open the card again for the receipt. Go back and open Activity to see the deposit.
8. From Wallet, press "Add a credential or relationship", then "A card from an agency". The Park Service has a free pass for a veteran. Add it, go back, and watch it come up in the pocket and catch the light.
9. Open Share. Tap the car rental request to see exactly which driving details it asks for. Decline and check the decision in Activity.
10. From Wallet, press "Add a credential or relationship", then "Someone to act for you". Choose what Alex may do and for how long. Ask Alex to accept. In this example Alex accepts right away. Press Done.
11. Press your initials in Wallet and switch to Casey Morgan. Close Account. Casey has a $640 refund to try and no Family card until you add a child. Tap the Common Access Card, show it at a checkpoint, press Done and share the traveler number with an airline.
12. Return to Wallet and press your initials. “Start this wallet over” restores the current person’s cards, requests and activity, including the unclaimed refund. Sound and haptic settings stay as you set them.

Nothing in the prototype asks you to type. Where a real version would ask for a child’s details, an address or a bank account, it shows samples. The accounts and their eligibility are made up. No money moves.

The two bank icons are local copies of the [Chase icon](https://www.chase.com/etc/designs/chase-ux/favicon-120.png) and [Wells Fargo icon](https://www17.wellsfargomedia.com/assets/images/icons/icon-normal_128x128.png) from their websites. Their use here does not imply endorsement. Larkspur Row Bank is invented.
