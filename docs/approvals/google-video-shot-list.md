# Google onboarding video: shot list

Google reviews one screen recording of the whole journey in the sandbox: entry screen → credential chooser →
Google Wallet consent and authentication → verified result. For a direct relying party it must show your real
display name, logo and privacy policy and terms links. Record it after `google-sandbox-test-plan.md` passes.

Google's test metadata shows "TEST USE ONLY Sandbox RP". The guide asks for your actual branding in the video
and does not say how a relying party gets its own branding into the sandbox. `[[ASK GOOGLE'S RELYING-PARTY SUPPORT
BEFORE RECORDING]]`

Record phone 2's screen (swipe down twice → Screen record), portrait, no audio needed.

| # | Shot | Seconds | Must be visible |
| --- | --- | --- | --- |
| 1 | The site's first screen in Chrome | 3 | The address bar with your HTTPS origin |
| 2 | Person icon → Ask for a mobile ID | 4 | The three choices, and the line that nothing is saved or sent |
| 3 | Choose Over 21, tap Ask your wallet | 3 | The tap itself |
| 4 | Android's credential chooser | 4 | The test ID pass listed |
| 5 | Google Wallet's consent screen | 6 | Display name, logo, privacy policy link, and only "Over 21" requested |
| 6 | Fingerprint or PIN | 3 | The prompt |
| 7 | Back on the site: Asked, Came back, Checks, Signed by | 8 | "OpenID4VP 1.0, signed", "Request signed: Yes", every check Yes. Scroll slowly. |
| 8 | Close the screen, open it again | 4 | The result is gone: nothing was kept |
| 9 | Ask again and cancel in the chooser | 6 | The site says no ID came back |

If the Android app is also submitted, record the same nine shots in the app. It has not been built yet.

Before sending: watch it through for any real name, email address or notification.
