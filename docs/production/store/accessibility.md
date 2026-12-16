# Accessibility: what was checked

Not a conformance statement. A VPAT or a Section 508 conformance report needs testing by people who use assistive technology, on real phones: `[[LOGIN.GOV ACCESSIBILITY TEAM]]`.

## Built in

- Every screen has one heading, at most one line of text, and one or two buttons. Buttons are at least 60 points tall.
- Every control has a role and a name that includes its visible words. The title is exposed as a heading; a failure is exposed as an alert and announced; progress lines are live regions.
- The wallet button on iPhone is Apple’s own control, with Apple’s own label.
- Reduce Motion: the opening animation is skipped and the first frame is the final layout. The harness checks this in the browser.
- Colour is never the only signal: failures have words, the finished passport has a tick.
- Text uses the system’s text size setting. The welcome and the scan screen were looked at on the simulator at the largest accessibility size.
- Typing is always available in place of the camera, and the website is always available in place of the app.

## Checked here

| Check | Where | Result |
| --- | --- | --- |
| Roles, names and states of controls | Browser build, by role queries in the driver | Passes |
| Reduce Motion first frame equals final layout | Browser build | Passes |
| Largest text size, light and dark appearance | iPhone simulator, by screenshot | See the PR’s screenshots; anything clipped is listed there |
| Layout at 390 by 844 and 390 by 664 | Browser build | Passes |

## Not checked

- VoiceOver and TalkBack read-through on a phone. The simulator cannot be driven by VoiceOver from here.
- Switch Control, Voice Control, external keyboard.
- The camera steps with a screen reader: finding the photo page and following head-turn prompts without sight. The prompts are text only today. A person who cannot follow them can use “Finish without it” and the website. `[[SPOKEN OR HAPTIC GUIDANCE FOR THE CAMERA STEPS IS A GAP]]`
- The head-turn prompt assumes a person can turn their head. `[[AN ALTERNATIVE THAT DOES NOT IS NEEDED BEFORE THIS IS THE ONLY ROUTE TO ANYTHING; TODAY IT IS NOT]]`
- Contrast was chosen from Login.gov’s palette and not measured screen by screen.
- Languages other than English. Login.gov serves Spanish, French and Chinese: `[[TRANSLATIONS]]`.

The screens drawn from page descriptions (sign in, create an account, verification, account) take their labels, hints, errors, headings and step position from the server’s description, with roles for headers, buttons, links, radios, checkboxes and the barcode image (named by its number). They have been checked in the browser build by role queries only. At the largest text size they were looked at on the iPhone simulator for sign in, create an account, the Social Security number step, sign-in methods, delete account and the rules of use; nothing was cut off, and field text is capped at the same scale as its label. **They have not been run with VoiceOver or TalkBack.**
