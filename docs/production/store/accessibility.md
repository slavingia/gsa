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

## Find benefits

Built in:

- Each screen has one level-one heading, which takes focus when the screen or the step changes. Questions and result groups are level-two headings.
- Yes and no are radios in a group named by the question; a choice among several is the same. The checked state is on the control. A second tap clears an answer, and the checked radio’s hint says so.
- A date is three labelled number fields with the number keypad, in a group named by the question, each also named with the question (“Your date of birth, Month”). A date that is not real is said in words under the fields and announced, and the border turns red as well.
- A rule on a benefit reads as its words and its state together (“…, Met”). The state is a word and a mark, never colour alone.
- Rows and buttons are at least 44 points tall; most are 48 to 64.
- Text in the finder follows the system text size without the 1.3 cap the older screens use: body text is not capped, titles and the bar stop at 1.5, typed dates at 2. Nothing has a fixed height.
- Nothing in the finder moves except the press feedback, which Reduce Motion already removes.

Checked here, in the browser build by `expo/scripts/finder.py`:

| Check | Result |
| --- | --- |
| Roles and names: every control is found by role and name, in English and Spanish | Passes |
| Focus: a new screen puts focus on its title; Tab then goes through the content in reading order, and the bar is before the title | Passes |
| Text at 3.1 times (each text grown to its cap), 390 by 664, four screens, both languages: no text cut off by its box or by a clipping parent | Passes, as a simulation: a browser has no Dynamic Type, so the script grows the text itself and lets a long word break as a phone does |
| Layout at 390 by 844 and 390 by 664 | Passes |
| Reduce Motion | Run with it on; nothing differs |
| Contrast, computed from the colours used and the lightest denim pixel in a screenshot (`#1E2C4E`) | White on denim 13.8:1; soft blue `#DCE5F6` on denim 10.9:1; the bar’s 80% white on denim 9.4:1. On white: ink `#14213D` 16.0:1, grey `#5B6472` 6.0:1, green `#126D3E` 6.4:1, red `#B3261E` 6.5:1. White on the button blue `#0A6FC2` 5.2:1. The outline of an unchosen answer `#8A93A6` on white is 3.1:1, which passes for a control’s edge and not for text. The placeholder letters in an empty date field (`MM`) are `#6B7280`, 4.8:1 |

Not checked: VoiceOver and TalkBack on a phone; Dynamic Type on a phone; Switch Control; whether moving focus between the three date fields by itself is wanted by people who use a screen reader.

## Alerts

Built in:

- Each screen has one level-one heading, which takes focus when the screen changes.
- Each switch is one control with the role of a switch, named by its title and its explanation together, with its state on the control. The whole row is the target, 64 points tall or more. On and off differ by the knob's position as well as colour.
- Each activity row reads as one item: what happened, then when.
- The switches, the pre-prompt and account activity scroll and follow the system text size without a cap on body text; titles stop at 1.5. The five short screens (the phone's question in the harness, Alerts are off, Unlock, Sign in to see it, Nothing new) are a title, a line and buttons, and stop at 1.3 like the app's older screens.
- Nothing moves except the press feedback, which Reduce Motion already removes. The switch does not animate.
- A switch that the server did not take goes back, and the line under the title says “That did not save. Try again.” It is not announced as an alert, which is a gap.

Checked here, in the browser build by `expo/scripts/alerts.py`:

| Check | Result |
| --- | --- |
| Roles and state | Three controls with the role `switch`; `aria-checked` true, true, false on first showing |
| Keyboard order on Alerts | Back, Sign-ins, Account changes, Show details, Turn off alerts, Done |
| Largest text (3.1× simulated at 390×664) | The pre-prompt, the switches and account activity: nothing clipped, everything reachable by scrolling. The first run found the pre-prompt's explanation drawn over its title and button on the fixed screen; it now scrolls |
| Contrast, computed | Switch track off `#7C8594` on white 3.7:1 and on `#0A6FC2` 5.2:1 (3:1 needed for a control); secondary text `#5B6472` on white 6.0:1; white on the blue button 5.2:1 |

Not checked: VoiceOver, TalkBack, Switch Control, the real largest text size, and the phone's own notification and Face ID sheets. Nothing has run on a phone.

