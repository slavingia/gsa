# Notes for app review

## What to tell the reviewer

> Login with America is an app for Login.gov accounts, published by the U.S. General Services Administration. A person can create a Login.gov account or sign in, and verify their identity with a passport chip or the ID in their wallet. Most people arrive from the website by a link while signing in to a government service; the app then does the ID step and returns them to the browser.
>
> Account creation inside the app creates a Login.gov account, which is free and is the same account the website uses. The account can be deleted inside the app: after signing in, Delete account, then the password. App Store Review Guideline 5.1.1(v), Account Sign-In, reads “If your app supports account creation, you must also offer account deletion within the app” (read at developer.apple.com/app-store/review/guidelines on 16 December 2026). Sign-in methods can be seen, added and removed in the same place. `[[THE SERVER MUST RETURN THE ACCOUNT, SIGN-IN METHODS AND DELETE-ACCOUNT PAGES AS DESCRIPTIONS; SEE login-gov-changes.md. ON THIS BRANCH THEY RUN ONLY AGAINST THE MOCK]]`
>
> The app has no web views and opens no browser for any sign-in or verification step. `[[RULES OF USE AND THE PRIVACY STATEMENT: LOGIN.GOV MUST PUBLISH THEM AS TEXT FOR THE APP TO SHOW. UNTIL THEN THE APP SHOWS THEIR ADDRESS AS TEXT AND DOES NOT OPEN IT, WHICH IS NOT GOOD ENOUGH TO SHIP: A PERSON AGREES TO RULES THE APP DOES NOT SHOW]]`
>
> Find benefits works with no account: on the first screen, tap Find benefits. It asks questions and lists federal benefits from USA.gov’s benefit finder. Answers are not saved or sent. Each benefit has one button that opens the agency’s website in the phone’s browser; that is the only place the app opens a browser.
>
> Notifications are asked for only after sign-in, when the person taps Alerts on the account page and then Turn on alerts. They tell the person that their account was signed in to or changed, and say nothing else. Tapping one asks for Face ID or the passcode and then shows account activity. Declining leaves every other part of the app working. `[[A TEST ACCOUNT AND HOW TO CAUSE A SIGN-IN FOR THE REVIEWER]]`
>
> PIV and CAC sign-in is not offered in the app; the sign-in screen says to use the website for it.
>
> NFC: the app reads the contactless chip in the person’s own passport (ISO 7816 application A0000002471001) after they scan the photo page. The data goes to Login.gov over HTTPS and is not stored on the device.
>
> Camera: used to read the two machine-readable lines on the passport’s photo page, on the device, and to take one picture of the person’s face that Login.gov compares with the passport photo. No picture is saved on the device.
>
> App Attest / Play Integrity: each request to Login.gov carries an attestation so the server can tell it comes from this app on a real device.
>
> Wallet ID: where available, the app asks the system wallet for the person’s ID with the system’s own sheet and button.
>
> Passkey: a person signed in inside the app can add face or touch unlock (a passkey, through the system’s own sheet) and sign in with it. A person who came from the website may create one after verifying; that one becomes usable only after they confirm it in their browser.

`[[ATTACH: GSA’S AUTHORITY TO PUBLISH; A CONTACT WHO CAN ANSWER REVIEW QUESTIONS; THE DEMO INSTRUCTIONS BELOW]]`

## How a reviewer can try it

A reviewer can now sign in, so the ordinary route is a **demo account**: an email address and password for an account on Login.gov’s staging server, with backup codes as its second step so no phone or authenticator is needed, given in the review notes’ sign-in fields. The review build points at that server. The reviewer still has no passport to hand, so the ID step needs one of two designs; the first is recommended.

**1. A review account whose ID step is answered by the server (recommended).** Signed in as the demo account, the reviewer reaches the ID step and taps Scan your passport. The server answers a review session’s chip post, face post and wallet post with fixed outcomes without needing a real passport, when the request carries a review credential that the staging server issued. The reviewer still cannot complete an NFC read without a chipped passport; the notes say so and include a screen recording of the whole flow on a real phone. Nothing in the production app changes: the app has no review mode, and the production server never accepts a review credential. `[[LOGIN.GOV ENGINEERING: STAGING SERVER, REVIEW ACCOUNT, RECORDING]]`

**2. A demo mode in the app.** A hidden switch that plays the flow with an invented passport. Not recommended: it puts acted data and an emulated chip inside the production binary, which this profile was built to exclude (`check-login-bundle.mjs` fails the build if they are present).

This branch has a third thing that is neither: a build made with `LOGIN_ALLOW_LOCAL=1` accepts a session from a launch argument so the simulator can be driven against the mock. That switch is compiled out of a build made without the variable and is not for review.

## Things a reviewer may ask about

- **Why does the app need a link to do anything?** The person signs in on the website; the app never sees a password.
- **The four agency seals on the welcome.** `[[PERMISSION FROM EACH AGENCY, OR REMOVE THEM FOR THE STORE BUILD]]`
- **Apple’s Verify with Wallet.** Needs the entitlement Apple grants on request and a merchant identifier. `[[GSA’S APPLE ACCOUNT HOLDER]]`
- **Encryption.** The build declares that it uses non-exempt encryption; see [the build notes](../build.md#export-compliance).
