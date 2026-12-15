# The Login.gov app

See what each agency has on file and download your own copy. When an agency asks for information, review the request, narrow it or decline. Share a personal copy through your phone’s share sheet. Login.gov would verify who you are without keeping the records.

This is a personal concept by Sahil Lavingia. It is not an official Login.gov or GSA product, website or plan. All personal details, records and codes are samples, and the codes do not scan.

- [Read the write-up](https://slavingia.github.io/gsa/)
- [Open the prototype](https://slavingia.github.io/gsa/prototype/)

Open Jordan’s [sample PDF](assets/samples/ssa-earnings-and-family-dec-2-2026-sample.pdf) or [earnings CSV](assets/samples/ssa-earnings-dec-2-2026-sample.csv). Both files came from the prototype.

## What is here

- `index.html` and `assets/` are the write-up. The [Public Sans license](assets/fonts/LICENSE.txt) and [Source Sans 3 license](expo/assets/fonts/OFL.txt) are included.
- `expo/` is the prototype, an Expo Router app with motion, sound and haptics.
- `prototype/` is the prototype's web build, committed so GitHub Pages can serve it.
- `docs/idp-api/`, `idp-mock/` and `examples/agency-ui/` are a sketch of the app as the identity provider's own front end: a design, an API contract, a mock of it, and an invented agency's pages around it.

## Running the prototype

```
cd expo
npm install
npx expo start
```

Press `w` for the browser. On a phone or a simulator it needs a native build (`npx expo run:ios` or `run:android`), because the NFC library is not in Expo Go. It has been run in a browser and in an iOS simulator. The Android build is untested. Set `EXPO_PUBLIC_START_AT` to a route such as `/chip?read=sample` when building, and the app opens on that screen. The round button at the top right of the wallet switches between three sample people and turns sound and haptics off. The round button with initials in Login.gov opens Account, with the people, the readers, sound and haptics.

### Choose a person

Hold the Login.gov splash that shows as the app opens, or press `p` while it shows, to choose a sample person and where they start. The same list is under your initials, at **Choose a person**. Each choice starts fresh and lands on its first screen. A link can open one directly with `?start=` and its id, on the directory ending in `/prototype/`. Refreshing an inner route on a static host may give a 404.

| Person | Start | `?start=` | Lands on |
| --- | --- | --- | --- |
| Jordan Rivera | First IRS sign-in | [`first`](https://slavingia.github.io/gsa/prototype/?start=first) (the default; `utah` still works) | IRS sign-in, not verified, with a Utah digital identity in the phone’s wallet |
| Jordan Rivera | Already verified | [`verified`](https://slavingia.github.io/gsa/prototype/?start=verified) | The wallet |
| Jordan Rivera | Medicaid review due | [`renewal`](https://slavingia.github.io/gsa/prototype/?start=renewal) | The wallet, with a notification from Utah |
| Jordan Rivera | Review where records disagree | [`mismatch`](https://slavingia.github.io/gsa/prototype/?start=mismatch) | The same, where wage records list a second employer |
| Jordan Rivera | At the tow yard | [`tow`](https://slavingia.github.io/gsa/prototype/?start=tow) | The yard’s request |
| Jordan Rivera | Income proof for a fee waiver | [`income`](https://slavingia.github.io/gsa/prototype/?start=income) | The pool’s question. The [local demonstration and message format](expo/INCOME.md) cover the signed round trip. |
| Jordan Rivera | Refund ready to claim | [`refund`](https://slavingia.github.io/gsa/prototype/?start=refund) | The refund card |
| Jordan Rivera | Records to see and share | [`records`](https://slavingia.github.io/gsa/prototype/?start=records) | Records |
| Jordan Rivera | Sign in against the API | [`api`](https://slavingia.github.io/gsa/prototype/?start=api) | Typed sign-in screens. They need the mock API running on your computer, and say so when it is not. See [the sign-in API](#the-sign-in-api). |
| Casey Morgan | Passport first | [`casey`](https://slavingia.github.io/gsa/prototype/?start=casey) | IRS sign-in, not verified. Login.gov offers a passport book in Casey’s current name. |
| Casey Morgan | Name change and a military ID | [`casey-verified`](https://slavingia.github.io/gsa/prototype/?start=casey-verified) | The wallet |
| Ana Lima | No Social Security number | [`ana`](https://slavingia.github.io/gsa/prototype/?start=ana) | IRS sign-in, not verified. Other ways to verify leads to a passport chip and the IRS’s record of a taxpayer ID. |
| Ana Lima | Verified with a taxpayer ID | [`ana-verified`](https://slavingia.github.io/gsa/prototype/?start=ana-verified) | The wallet |

The Pages links show these starts once this branch is published. Continue with Login.gov on the IRS page opens the Login.gov app, the phone checks your face, and Login.gov takes it from there. The face check is acted: it reads nothing.

Utah’s [State-Endorsed Digital Identity program](https://sedi.utah.gov/what-is-sedi/) is law, but [Utah had not issued one to residents](https://sedi.utah.gov/faq/) when this was written, and [the mobile driver license program ends January 1, 2027](https://dld.utah.gov/utah-mdl/). The sign-in imagines a resident who holds one. Utah has not chosen a credential format. The prototype models an ISO mobile document. The Utah, IRS, TSA and CBP interactions here are proposals. [See the sources and the assumptions behind the screens](.github/pr/verify/SOURCES.md).

On a short screen, such as a phone browser with its bars showing, inner screens move their title into the top bar so the fullest ones still fit.

After changing the app, run `npm run lint`, `npm run typecheck`, `npm test`, `npm run export:web` and `python3 scripts/check_web.py` in `expo/`, in that order. Commit the new `prototype/` with your change. The last check taps and drags through the web build as each person. The [script](expo/scripts/check_web.py) lists the commands to install Playwright and Chromium. Run `node --test scripts/mdl.test.mjs` with a Node version that can load TypeScript directly to check the signed test data. The browser uses Web Crypto to verify the fixture on HTTPS or localhost. If the signature fails or Web Crypto is unavailable, try another document. The web test uses a browser test camera for the permission, capture and cleanup checks.

The sounds are synthesized by `expo/scripts/make_sfx.py`. Edit a recipe there and run `npm run sfx` to regenerate them.

## The sign-in API

Could the identity provider serve an API, with this app as its pages, in place of HTML from Rails? [`docs/idp-api/`](docs/idp-api/README.md) works through it against [GSA-TTS/identity-idp](https://github.com/GSA-TTS/identity-idp): what moves, what stays on the server, what an agency could build itself and what it could not. It is one person's sketch. No agency has asked for it.

```
node idp-mock/server.mjs
cd expo && npm run web
```

The first line starts a mock of the API on `127.0.0.1:4180` and an invented agency's page on `127.0.0.1:4190`. It needs Node 22 and nothing else. Then choose **Sign in against the API** on the splash's list, or start from the agency page. Sign in, create an account, reset a password, add and remove sign-in methods, and go to the agency and back. The accounts are invented and the screens offer to fill them in. The mock shows the codes it would have sent.

These are the only screens that take a typed password or code. Never type a real one.

`node --test` in `idp-mock/` runs its tests. `python3 scripts/check_web.py --case api` in `expo/` drives the screens against it.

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

Start at `/prototype/?start=utah`. Keep the same tab open so it remembers the first sign-in. There’s no real IRS account behind this page. The people, street addresses, records and account numbers are invented. The prototype has no text entry.

1. **Check a refund.** On the IRS page, press **Continue with Login.gov**. Login.gov needs to verify Jordan Rivera. Choose **Use Utah digital identity**.
2. **Read the request.** In the phone’s wallet, open **See the data fields**. Login.gov asks for given and family names, birth date, ID number and expiration. The photo, address and driving privileges stay in the wallet. **Verify another way** is on this step too.
3. **Share.** Press **Share with Login.gov**. The browser checks a signature made with a test key. There is no selfie and the camera is never requested.
4. **Try a second visit.** Press **Sign out**, then **Continue with Login.gov**. This example assumes the phone is still signed in to Login.gov. The IRS opens immediately. Tap the Login.gov notification and choose **Yes, it was me**. Sign out and continue again. Open the new notification and choose **No, sign them out**. The IRS session ends. Press **Review Login.gov activity** to see the report. The banner, sessions and revocation all work inside this tab.
5. **End a session later.** From Activity choose **Open IRS** and continue again. Dismiss the banner. Choose **Login.gov app** to see the verified card land. Press **Activity**, then **End session**. Check **Open IRS** for the signed-out page. Choose **Login.gov app** to return.
6. **Choose what to show.** Pull the Utah license out of the pocket. Compare **Age**, **Driving** and **Whole card**. On **Age** press **Show a code**, then **See what they see**. The checker sees an age answer and a photo. Press **Done** and go back.
7. **Fly and come home.** In **Share**, choose **TSA checkpoint**, then **Show QR code** and **See the officer’s reader**. After **Done**, choose **Tap**, **Tap to share** and **See the officer’s reader**. The proposed reader gets a name, birth date and photo and keeps nothing. TSA would have to accept this attestation. Carry physical ID. Press **Done**, then go back to **Share**. Open **Coming home**, press **Compare photos** and review the $18 book. Press **Send declaration**. Jordan still needs a physical passport and inspection by a CBP officer. No code scans, no NFC signal is sent and no information goes to an agency.

### Renew Medicaid without paperwork

Start at `/prototype/?start=renewal`. Utah has not agreed to any of this. The case, dates, wages and employers are invented. The phone numbers and address on the Department of Workforce Services page are the real ones from its handout, and nothing contacts them.

1. **Open the notification.** Login.gov says Utah’s Department of Workforce Services (DWS) has a Medicaid review due December 31 for Sam and Mia. Tap it. If it goes away, the review is under **Share → Benefits**.
2. **Read what would be used.** Who Jordan is, the household, the address, the wages and other coverage each name their source. There is nothing to type. **Add a child** opens Family, and adding Leo makes the household five. **I moved** opens the address change.
3. **Approve.** Press **Approve and renew**. The IRS, Utah wage records and Utah Medicaid answer in turn. Press **See your coverage** for the receipt: both children through December 31, 2027, and what went to DWS from where, once. The card is in the pocket and the share is in **Activity**.
4. **Reuse it.** On the card press **Use this for SNAP too**, then **Approve for SNAP**. The SNAP review uses the same facts.
5. **Say something changed.** Press your initials, then **Start this wallet over**. Open the review, press **This changed** on Income and choose **My hours changed**. Approve. DWS asks for one pay stub by January 15 and the children stay covered. **How to send it** lists myCase, phone, mail, fax and an office.
6. **See a mismatch.** Open `/prototype/?start=mismatch`, or press your initials and choose **Start with a wage mismatch** (shown on a tall screen). Utah’s wage records list a second employer. Approving leads to one question about that job, a due date and coverage that continues.
7. **Decline, or renew another way.** Start over and press **Decline**. Nothing is shared and the DWS page says what happens next and by when. **Renew another way** is always on the request. It lists the ways that need no app and says that using the app is optional.
8. **Switch to Casey.** Casey lives in North Carolina and has no review due.

### More to try

- **A different first visit.** In Wallet press **JR**, choose **Casey Morgan**, then **Start unverified**. Continue from the IRS. Choose **Use passport chip**, then **Read passport chip**. This short illustration skips the actual read. In **Login.gov wallet**, compare the name on Casey’s older North Carolina license with the passport. Open the **Common Access Card** and try sharing a traveler number for one booking.
- **More ways to verify.** From the IRS, continue with Login.gov and choose **Other ways to verify**. Check the dated state list. Try a non-driver ID, a Post Office visit or an agency review without a Social Security number. The proposed review needs other identity evidence. An ITIN alone cannot establish identity. The [IRS directs ITIN holders to ID.me today](https://www.irs.gov/help/creating-an-account-for-irsgov).
- **Your cards.** Drag a card to another slot or use **Arrange cards** under your initials. Tap the big card to compare addresses and confirm a move by letter. Use the round button on a license to make a phone copy. Withdraw it in Activity.
- **An instant payment.** Open Jordan’s **Tax refund**, choose savings at Wells Fargo and approve the $1,284 deposit. The IRS, Treasury’s Fiscal Service and the bank answer in turn. Reopen the card for a receipt. If you started at the IRS, **Activity → Open IRS** shows the new refund status after sign-in. Casey’s example is $640. No money moves.
- **Family and sharing.** In **Family**, claim Mia’s Trump Account or add Leo. From **Add a credential or relationship**, check for a parks pass or choose what Alex may do at VA. In **Share**, try the tax preparer’s request with the optional record off. End access in **Activity** and try Undo. Ending an IRS session is final.
- **Reset.** Press your initials and choose **Replay the opening** to see the cards settle. **Start this wallet over** restores the current person’s original verified wallet with an unclaimed refund. **Start unverified** returns to the IRS and clears the proof and sessions. Both preserve sound and haptic settings. Reloading starts from the URL.

### Records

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
