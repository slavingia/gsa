# Device tests: exact taps, and what to write down

These are the checks that cannot be done without real phones. For each row write what you saw, word for word
where there is text, and take a screenshot. Paste the results into issue #13. A "no" is as useful as a "yes".

Every screen keeps what it reads on that screen only and forgets it when closed. Use your own ID or a tester's who
agrees; blur the screenshots before posting.

## Before you start

- iPhone A: the reader. A native build of this app (`cd expo && npx expo run:ios --device`).
- iPhone B: holds a driver's license or state ID in Apple Wallet.
- Android C: holds a mobile driver's license in Google Wallet (production mode).
- Optional: a phone with Samsung Wallet or a state's own ID app.
- To trust real issuers in the build: `npm run vical -- <the file you downloaded from AAMVA>` and `npm run iaca`
  before building. Do not commit what they write.

## A. Our Bluetooth reader against a real Apple Wallet ID

1. iPhone B: double-click the side button → tap the ID. Note whether it offers a QR code at all, or only "hold
   near reader".
2. iPhone A: person icon → **Read an ID nearby** → **Scan the code** → point at iPhone B.
3. If iPhone B shows no code: iPhone A → **Tap the phones together instead** → hold the tops together.

| Write down | |
| --- | --- |
| Does Apple Wallet show a QR code for a reader that is not Apple's? | |
| With the tap: did iPhone A report a handover, and which error text if not? | |
| What iPhone B shows about who is asking (our reader has no certificate Apple trusts) | |
| The lead line and every row under "Checks" on iPhone A | |
| "Signed by" row: issuer and whether it says Trusted | |

## B. The iPhone's own reader, Display Only

Needs the build from `apple-id-verifier-display-only.md`.

1. iPhone A: person icon → **Check an age in person** → **Check for 21 or over**.
2. Hold iPhone B near the top of iPhone A. Approve on iPhone B.
3. On iPhone A's sheet, press the approve button, then run it again and press the other one.

| Write down | |
| --- | --- |
| Did the screen open and say "Hold the other phone near the top of this one."? | |
| What the Apple sheet shows after the read | |
| "Came back" row after approving, and after rejecting | |
| If it failed: the exact sentence under "Not checked" | |
| **Unknown 1:** repeat with Android C (Google Wallet), with Samsung Wallet and with a state app. Does Apple's reader read each? | |

## C. Our reader against a Google Wallet license

The Android app has not been built, so use iPhone A as the reader.

1. Android C: Google Wallet → the license → the QR or "show to reader" option.
2. iPhone A: **Read an ID nearby** → **Scan the code**.
3. Then try **Tap the phones together instead** with Android C showing the license.

| Write down | |
| --- | --- |
| QR path: every row under "Checks" | |
| Tap path: does it connect? The tap uses static or negotiated handover; note the error text if it fails | |
| What Android C shows about who is asking | |
| **Unknown 2:** the same with Samsung Wallet: does it answer a reader with no certificate, and what does it show? | |

## D. Apple Wallet on the web

Without Apple's certificate:

1. iPhone B, Safari → the site → person icon → **Ask for a mobile ID** → **Over 21** → **Ask your wallet**.

| Write down | |
| --- | --- |
| Does a sheet appear at all? Its exact words | |
| The sentence the app shows afterwards | |

With Apple's certificate in the signer (after approval), repeat and add:

| Write down | |
| --- | --- |
| "Request signed" row says Yes | |
| Apple Wallet's sheet names the brand | |
| Every row under "Checks". This is the first real Apple Wallet answer `annexc.ts` will have opened; if "Opened on this page" fails, copy the error | |

## E. Google Wallet on the web, production

1. Android C, Chrome → the site → **Ask for a mobile ID** → **Over 21** → **Ask your wallet**, with the signer off.

| Write down | |
| --- | --- |
| Does production Google Wallet answer an unsigned request from a site that has not onboarded? | |
| The chooser's and Wallet's exact words if not | |

After onboarding, repeat with the signer on and record the same rows as the sandbox plan.

## F. Still unknown after these

- **Unknown 3: how TSA's readers are trusted by the wallets.** No test here can show it. It needs a question to
  TSA or to the wallets' teams: `[[WHO YOU WILL ASK]]`.
