# Privacy answers

Taken from what the app sends in this branch. The app has no analytics, no advertising, no crash reporter and no third-party SDK that collects data. It talks to one host, the Login.gov server it was built for.

## What leaves the phone, by path

| Path | Sent to Login.gov | Kept on the phone |
| --- | --- | --- |
| Every path | The capture-session reference from the link; an attestation header (App Attest or Play Integrity/key attestation output) whose key identifier is the same for every request from one installation | The attestation key identifier, in the app’s own storage. Nothing else. |
| Account, when opened cold | What the person types into Login.gov’s own pages, drawn by the app and posted to the same endpoints the website’s pages use: email address, password, one-time codes and backup codes, phone number, **Social Security number**, and anything a later Login.gov step asks for. The app adds nothing to these and sends them nowhere else. | Nothing typed. The session is a cookie in the system’s cookie store for the app, set by Login.gov as HttpOnly; the app’s code does not read or store it. |
| Wallet ID | The wallet’s response to Login.gov’s request, as the wallet returns it. Which elements it contains is set by the server’s request `[[LIST THE ELEMENTS LOGIN.GOV WILL REQUEST: FOR EXAMPLE NAME, DATE OF BIRTH, DOCUMENT NUMBER, PORTRAIT]]`; the person sees and approves them on the wallet’s own sheet. | Nothing |
| Opening an agency’s page from a benefit | Nothing from the app. The phone’s browser opens the agency’s public address | Nothing |
| Passport chip | The chip’s security object and the data groups read: data group 1 (name, date of birth, sex, nationality, passport number, expiry date, issuing country), data group 14 and 15 (the chip’s public keys), and data group 2 (**the passport portrait**) when the server asks for it. The chip’s signature over the server’s nonce. A short record of which checks the phone ran. | Nothing. The three fields read from the photo page and the chip’s bytes are held in memory for the read and cleared after the post, except the two answers the benefit finder keeps in memory (see Find benefits). |
| Camera on the photo page | Nothing. Text recognition runs on the phone; no frame or picture is sent or stored. | Nothing |
| Face picture | One JPEG of the person’s face, and a record of the head-turn prompts and when each was met | Nothing |
| Find benefits | Nothing. The questions and rules are inside the app and the answers are compared on the phone. No request is made | Nothing on disk. The answers are in memory until the app closes or the person clears them. After a passport read the server accepted, two of them come from the chip (date of birth; citizenship when the passport is a U.S. one) and are held the same way |
| Alerts | Only after **Turn on alerts**: the push token, the platform, which kinds are on and whether details are on. Then, to show account activity, a request for it over the signed-in session | The last token the server accepted and the switches, until sign-out or **Turn off alerts** | Apple or Google deliver each alert, so they learn that this phone has the app and when an alert was sent. The alert text names no person, website or agency unless **Show details** is on |
| Passkey | The new credential’s public key and identifier (a WebAuthn registration response) and a device label such as “iPhone” | The passkey itself, in the system’s password manager, where it may sync to the person’s other devices |

What the server and any vendor keep, and for how long, is not the app’s to answer: `[[LOGIN.GOV RETENTION FOR CHIP DATA, PORTRAIT AND FACE PICTURE]]`.

## App Store privacy details

Tracking: **No.** Data used to track you: none.

| Apple data type | Collected | Linked to the person | Purpose |
| --- | --- | --- | --- |
| Contact Info: Name | Yes (from the passport or wallet ID) | Yes | App Functionality |
| Contact Info: Email Address | Yes (typed, when signing in or creating an account) | Yes | App Functionality |
| Contact Info: Phone Number | Yes (typed, for the phone check or a text-message code) | Yes | App Functionality |
| Sensitive Info / Other Data: Social Security number, password | Yes (typed into Login.gov’s pages; Apple has no label for a government ID number or a credential, so these go under Other Data Types, `[[CONFIRM AGAINST APPLE’S DEFINITIONS]]`) | Yes | App Functionality |
| Identifiers: User ID | Yes (passport number; treat as a government ID number) | Yes | App Functionality |
| Identifiers: Device ID | Yes (the attestation key identifier, per installation; and, once the person turns on alerts, the push token Apple or Google issues) | Yes | App Functionality |
| Sensitive Info | Yes (a face picture used for comparison is biometric data; nationality) | Yes | App Functionality |
| User Content: Photos or Videos | Yes (the face picture; the passport portrait read from the chip) | Yes | App Functionality |
| Other Data | Yes (date of birth, sex, document expiry, issuing country, the chip’s signed data) | Yes | App Functionality |
| Location, Contacts, Browsing, Search, Purchases, Financial, Health, Usage Data, Diagnostics | No | | |

Eight types are declared in the build’s privacy manifest: these six and email address and phone number (`PRIVACY` in `expo/app.config.ts`). The type identifiers were checked against Apple’s list of `NSPrivacyCollectedDataType` values; which label a passport number and a face picture belong under was judged from the label names, and `[[APPLE’S DEFINITIONS SHOULD BE RE-READ AT SUBMISSION]]`.

Find benefits adds no data type to either store’s form: its answers (date of birth, marital status, disability, income, military service, a death in the family) are sensitive, and they are not collected, because they never leave the device. Apple’s and Google’s definitions of “collect” both turn on data leaving the device `[[CONFIRM AT SUBMISSION]]`.

## Play data safety

- Does the app collect or share user data? **Collects: yes. Shares with third parties: no** `[[UNLESS LOGIN.GOV’S FACE-MATCH VENDOR RECEIVES DATA DIRECTLY FROM THE APP; IN THIS DESIGN IT DOES NOT]]`.
- Is all data encrypted in transit? **Yes** (HTTPS only; the build refuses any other server address).
- Can users request deletion? **Yes, in the app** (Delete account, after signing in) and on the website `[[LOGIN.GOV’S ACCOUNT AND DATA DELETION URL FOR THE PLAY FORM, AND WHAT IS RETAINED AFTER DELETION]]`
- Data types: Personal info: Name; Email address; Phone number; Other info (date of birth, nationality, sex, Social Security number). Personal info: User IDs (passport number). `[[PLAY HAS NO TYPE FOR A PASSWORD; IT IS NOT DECLARED AS COLLECTED DATA UNDER PLAY’S DEFINITIONS, CONFIRM]]` Photos and videos: Photos (face picture, passport portrait). Device or other IDs (attestation key identifier). Each: collected, not shared, required, purpose App functionality (and Fraud prevention, security and compliance).
- Not collected: location, financial info, health, messages, contacts, app activity, web browsing, app info and performance.

## Permissions

| Permission | Why | When asked |
| --- | --- | --- |
| Camera | Read the photo page’s two lines; take the face picture | First use of the camera step |
| NFC | Read the passport chip | iPhone shows its sheet at each read; Android needs NFC switched on |
| Identity (Apple Wallet) | Present the wallet ID | On the wallet’s own sheet |

Not requested: microphone, photo library, location, contacts, Bluetooth.

Notifications are requested only when a signed-in person taps **Turn on alerts** ([alerts.md](../alerts.md)). Face ID is used for one thing: before account activity is shown after a tap on an alert. The app never sees the face or the fingerprint, only whether the phone's check passed.
