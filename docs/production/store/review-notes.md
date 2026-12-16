# Notes for app review

## What to tell the reviewer

> Login is a companion to the Login.gov website, published by the U.S. General Services Administration. It has no sign-in and no content of its own. It opens from a link that the website gives a signed-in person who is proving their identity, does one job, and returns them to the browser. Opened by itself it shows one button that leads to the website.
>
> NFC: the app reads the contactless chip in the person’s own passport (ISO 7816 application A0000002471001) after they scan the photo page. The data goes to Login.gov over HTTPS and is not stored on the device.
>
> Camera: used to read the two machine-readable lines on the passport’s photo page, on the device, and to take one picture of the person’s face that Login.gov compares with the passport photo. No picture is saved on the device.
>
> App Attest / Play Integrity: each request to Login.gov carries an attestation so the server can tell it comes from this app on a real device.
>
> Wallet ID: where available, the app asks the system wallet for the person’s ID with the system’s own sheet and button.
>
> Passkey: after verifying, the person may create a passkey for their Login.gov account. It becomes usable only after they confirm it in their browser.

`[[ATTACH: GSA’S AUTHORITY TO PUBLISH; A CONTACT WHO CAN ANSWER REVIEW QUESTIONS; THE DEMO INSTRUCTIONS BELOW]]`

## How a reviewer can try it

A reviewer has no Login.gov session and no passport to hand, so the app as built shows them only “Start on the website”. Two designs; the first is recommended.

**1. A review link (recommended).** Login.gov’s staging server issues a capture-session link for a review account, valid for the review period, and the review build points at that server. Opening the link in the app shows the real welcome. The server answers a review session’s chip post, face post and wallet post with fixed outcomes without needing a real passport, when the request carries a review credential that the staging server issued. The reviewer still cannot complete an NFC read without a chipped passport; the notes say so and include a screen recording of the whole flow on a real phone. Nothing in the production app changes: the app has no review mode, and the production server never accepts a review credential. `[[LOGIN.GOV ENGINEERING: STAGING SERVER, REVIEW ACCOUNT, RECORDING]]`

**2. A demo mode in the app.** A hidden switch that plays the flow with an invented passport. Not recommended: it puts acted data and an emulated chip inside the production binary, which this profile was built to exclude (`check-login-bundle.mjs` fails the build if they are present).

This branch has a third thing that is neither: a build made with `LOGIN_ALLOW_LOCAL=1` accepts a session from a launch argument so the simulator can be driven against the mock. That switch is compiled out of a build made without the variable and is not for review.

## Things a reviewer may ask about

- **Why does the app need a link to do anything?** The person signs in on the website; the app never sees a password.
- **The four agency seals on the welcome.** `[[PERMISSION FROM EACH AGENCY, OR REMOVE THEM FOR THE STORE BUILD]]`
- **Apple’s Verify with Wallet.** Needs the entitlement Apple grants on request and a merchant identifier. `[[GSA’S APPLE ACCOUNT HOLDER]]`
- **Encryption.** The build declares that it uses non-exempt encryption; see [the build notes](../build.md#export-compliance).
