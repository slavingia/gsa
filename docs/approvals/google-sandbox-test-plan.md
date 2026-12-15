# Google Wallet sandbox: test plan

Google says the sandbox needs no intake form and no approval for relying parties. It does need two Android phones
you can reset and an account on Google's sandbox allowlist, which is a form you send yourself.

The Android app in this repository has never been built: the Android SDK is not on this Mac. This plan tests the
**website** in Chrome on Android, which needs no Android build.

## What you need

- Phone 1: any Android phone with NFC. It pretends to be a passport.
- Phone 2: an Android phone that is not rooted, Google Play services 24.38 or later, that you can wipe Wallet on.
  Switching to sandbox deletes its production Wallet data.
- A `@gmail.com` account for phone 2.
- The site served over HTTPS from an origin you control, and `signer/` reachable over HTTPS.

## Steps

1. **Allowlist.** Send Google's "Google Pay Sandbox Access Request" form (linked from
   https://developers.google.com/wallet/identity/verify/sandbox) with the Gmail address. If digital IDs have not
   launched where you are testing, Google also asks you to email the address to its relying-party support.
2. **Sandbox mode, phone 2.** Settings → your Google Account at the top → All services → Other → TapAndPay
   Environment → SANDBOX → OK → reboot. Open Google Wallet → profile picture → Wallet settings → bottom of the page
   says SANDBOX.
3. **Passport simulator, phone 1.** Install the "Utopia ePassport Simulator" app Google's page links to. Add a
   passport entry.
4. **Test ID pass, phone 2.** Google Wallet → Add to Wallet → ID → ID pass. Type the simulator entry's details for
   the MRZ step. Hold phone 1, with the simulator's MRZ page open, to the back of phone 2 for the NFC step.
5. **Quick check.** On phone 2 open verifier.multipaz.org in Chrome and ask for an ID pass. If that works, the
   phone and the test ID are fine.
6. **Signer with Google's sandbox key.** From Google's sandbox page, section "Sandbox test keys & metadata", copy
   the private key and the public certificate into two files outside the repository, and the metadata string into
   the environment:

   ```sh
   READER_ORIGINS=https://[[YOUR ORIGIN]] \
   GOOGLE_READER_KEY_FILE=~/.reader-keys/google-sandbox/key.pem \
   GOOGLE_READER_CERT_FILE=~/.reader-keys/google-sandbox/cert.pem \
   GOOGLE_RP_METADATA=[[THE SANDBOX METADATA STRING FROM GOOGLE'S PAGE]] \
   node signer/server.mjs
   ```

   They are Google's test keys, trusted only in the sandbox. Do not commit them and do not use them in production.
7. **Trust the Utopia issuer in the build.** In `expo/`: `npm run iaca -- --sandbox`. This writes a git-ignored
   file with the state roots and Google's sandbox root. Then
   `EXPO_PUBLIC_READER_SIGNER=https://[[SIGNER HOST]] npm run export:web` and serve that build from your origin.
   **Do not commit that build:** it carries certificates the repository must not.
8. **Ask.** On phone 2, Chrome → your site → person icon → Ask for a mobile ID → choose **Over 21** → Ask your
   wallet. The sandbox ID is an ID pass, so use **Over 21** or **Name and birth date**: both ask for the license
   and both ID pass document types. **Name and address** asks for a license only and will not match.

## What should happen, and what to write down

| Check | Expected | Seen |
| --- | --- | --- |
| Credential chooser opens and lists the test ID pass | Yes | |
| Google Wallet's consent screen names "TEST USE ONLY Sandbox RP" | Yes, from the sandbox metadata | |
| Only the element asked for is listed | Yes | |
| The app's "Asked" section says **OpenID4VP 1.0, signed** and **Request signed: Yes** | Yes | |
| "Came back" shows the value | Yes | |
| Every row under "Checks" says Yes | Yes. "Vouched for by AAMVA" will say no: the Utopia root is not AAMVA's. | |
| Document type under "Signed by" | ID pass, or ID pass (photo ID) | |
| Cancel in the chooser | The screen says no ID came back and offers the sample wallet | |
| Desktop Chrome, same site | A QR code for the phone to scan (signed requests are what allow this) | |
| Signer stopped, ask again | The request goes out unsigned; write down whether Google Wallet answers it | |

Anything that differs from "Expected" is a finding. Copy the text of the screen into the issue.
