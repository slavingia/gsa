# A wallet for Login.gov

See what each agency has on file and download your own copy. When an agency asks for information, review the request, narrow it or decline. Share a personal copy through your phone’s share sheet. Login.gov would verify who you are without keeping the records.

This is a personal concept by Sahil Lavingia. It is not an official Login.gov or GSA product, website or plan. All personal details, records and codes are samples, and the codes do not scan.

Open Jordan’s [sample PDF](assets/samples/ssa-earnings-and-family-dec-2-2026-sample.pdf) or [earnings CSV](assets/samples/ssa-earnings-dec-2-2026-sample.csv). Both files came from the prototype.

GitHub Pages serves the published [write-up](https://slavingia.github.io/gsa/) and [prototype](https://slavingia.github.io/gsa/prototype/). To try changes on this branch, run the app locally.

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

Press `w` for the browser, or open it in Expo Go or a simulator. The web build uses the system share sheet when the browser supports the selected file. Otherwise the same button says Download. Press your initials at the top right of the wallet to switch between sample people or change the sound and haptic settings.

On a short screen, such as a phone browser with its bars showing, inner screens move their title into the top bar so the fullest ones still fit.

After changing the app, run `npm run lint`, `npm run typecheck`, `npm run export:web` and `python3 scripts/check_web.py` in `expo/`. Commit the new `prototype/` with your change. The check taps and drags through the web build as both people, including every pull, PDF and CSV downloads, agency approvals, the Web Share API with a test double, corrections, refusals and later address updates. The [script](expo/scripts/check_web.py) lists the commands to install Playwright and Chromium.

The sounds are synthesized by `expo/scripts/make_sfx.py`. Edit a recipe there and run `npm run sfx` to regenerate them.

## A five-minute demo

Start with Jordan Rivera. All the names, addresses, decisions and dates are samples. Nothing asks you to type.

1. **See your records.** Open **Records → Social Security**. Read what the agency holds and how to get your record today. Press **Pull a copy**. Compare three years of earnings, check which children are listed and look at the two dates. Only Jordan has this copy.
2. **Download a file.** In a browser that shows **Download**, choose **Full PDF** and download it. Open the file and compare it with the screen. Switch to **Earnings CSV** for a spreadsheet with one row per year and no children’s names. On short screens the format choices say **PDF** and **CSV**. If the button says **Share**, use the save option in the system sheet instead.
3. **Answer an agency request.** Go back to the tabs. Open **Share** and tap the first IRS request, **Name and earnings from Social Security**. The IRS asks for a tax review. Select **2024**, leave **Family link** off and press **Approve once**. The receipt shows Jordan’s name and $69,560. Press **Done** and open **Activity → See details**. The other years and both children stayed out. You can answer a request even if you never pulled a copy.
4. **Share your own copy.** On a phone, return to **Records → Documents → Earnings and family**. Choose a format and press **Share**. The phone’s share sheet offers ways to save the file or share it with an app. The full PDF includes the family names even though the IRS approval left them out. Activity records an export. The wallet can’t see where the file went or take it back.

For another pass, open **Wallet**, press the initials and choose **Start this wallet over**. That restores the current person’s sample records, requests, activity, cards and refund. It leaves files you saved outside the app alone. You can also choose **Casey Morgan** for a fresh wallet with 13 sources, an earlier name on file and no children listed at the start.

## Other records to try

Use Jordan for these examples unless noted. Start over between them.

- **Read a saved version.** Pull the IRS record under **Income and work**. Open **Addresses differ** in Wallet. Compare the Postal Service address with the addresses at the IRS and VA. Approve just the IRS request. The IRS copy in Documents keeps the old address. Use the round info button to check the current source and **Pull a new copy**. The address on the printed license stays put.
- **Narrow or decline a request.** For Casey, open **Names differ**. Review the IRS request, turn off earnings and approve the name alone. Education still has the old name. Close its request to leave it open in Share, or decline to log the decision without sharing anything.
- **Stop future updates.** In Share, the IRS and VA each ask for a mailing address from USPS. Approve **Ongoing** for each. In Activity, end **USPS to IRS**. Try **Undo**, then end it again. In Wallet, open **Verified person → Change your current address**, choose Queens, send the letter and confirm. Open the new **USPS request**. Only VA still has permission for updates. Approve the forwarding order and look for the separate VA receipt.
- **Check a family link.** Approve the IRS earnings request with the optional family link and ongoing updates. Add Leo through Family. The receipt still lists only Sam and Mia. A new child or earnings year needs new approval.
- **Look at other sources.** Compare principal and interest on a student loan, check Medicare coverage dates or read a VA disability rating. Share has requests from Education for income and from VA for service dates. Each lists its own purpose.
- **Try a limit.** In Share, the DMV asks for proof of residence. It refuses a forwarding order before receiving an address. The IRS request for confidential Census household answers is blocked. You can still get your own age search transcript. The DMV request for a passport birth date leaves the original date on the driving record while the office reviews it.

See the [agency guide in the write-up](index.html#agency-guide) for ways to get your records today. The prototype keeps its state in memory. No agency is contacted. Exporting a sample file to your device or share sheet is real.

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
