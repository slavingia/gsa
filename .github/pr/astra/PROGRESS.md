# A wallet for Login.gov

## December 13, 2026 · Baseline

- Started on `astra-instant-refund` at `8d551411c78a58955ade0c2fc6977c4a6065cdd5`. Read the repo rules, Expo guidance, demo, sample data, store, claim, Family and tax flows before changing the app.
- Captured the original committed build in Chromium on loopback at 390 × 844 and 390 × 664. The WebP files in `before/` are named for the screen or state, including the app and browser views of a check. The write-up is split by section at 1440 and 390 pixels. The desktop prototype is beside the wide captures. No real records, bank details or external services are involved in these runs.
- The original test uses a fixed port below 19000 and leaves a temporary server directory behind. Use a temporary loopback server on a high port and clean up after it. Keep dependencies in the ignored Expo directory and test tooling in temporary storage. Initial free space was 5.5 GiB.
- The samples already distinguish Casey’s current name from the one printed on the license. The refund should go to the current name. A refund is a claim, then a receipt. It should never be copied to a phone wallet, offered as a fact to share, or marked as revocable access in Activity.
- The Federal Reserve describes [what FedNow does for banks and credit unions](https://www.federalreserve.gov/paymentsystems/fednow_faq.htm) and [the addition to Fiscal Service’s Digital Payout program](https://www.frbservices.org/news/fed360/issues/news-u-s-treasury-announces-fednow-service-available-instant-federal-agency-disbursements/). The IRS claim, identity credential and bank connection in this wallet are proposals. Leave person-to-person transfers out.
- Reviewed 59 matching captures at each phone size, all 16 page sections at both widths and the desktop wallet. The 15 wrapped hints, clipped title after sending a letter, small End and Undo targets, faint switch tracks and terms below the fold at 664 points need attention. Casey’s license and checker currently contradict the name marked On ID. The sample code screen invites people to scan a code that cannot scan. Keep the denim, stitched pocket, quiet card faces and side-by-side examples.

## December 13, 2026 · Test setup

- Replaced the fixed port and long-lived temp directory with a loopback server on an OS-assigned high port, shut down by the test. Added failed network requests to the HTTP and console checks. Reduced redundant pauses between steps while keeping the capture option.
- Lint, typecheck, export and the original two-person walkthrough passed. Re-exporting the untouched app also refreshed the bundled manifest, which still described async web routes despite `app.json` setting them off.

## December 13, 2026 · Part 1 · Refund

- Added a $1,284 IRS refund for Jordan and a $640 refund for Casey, both from the sample 2025 return. The existing tax preparer request is for 2026. Each person has two eligible masked accounts and a third at a bank without instant deposits. Left the third account visible with an explanation and no action. No account is chosen in advance.
- Tapping or carrying out the plum card shows a Verified payee credential for the person’s current name. The approval repeats the amount and masked destination. The IRS, Treasury’s Fiscal Service and the selected bank answer in turn. The same card becomes a receipt. The payment goes into past Activity once, without an End or Undo control.
- Kept the transfer above the navigation stack so leaving the card after approval does not cancel a payment. Confirmed that by backing out while Casey’s deposit was in progress and reopening the receipt. Resetting the wallet or switching person clears the entire sample transaction.
- The first short-screen capture cut through the ineligible bank’s explanation and hid the finality warning. Tightened the short credential, bank labels and supporting text. Visually checked both sizes and added viewport assertions for the warning and unavailable account. The test also covers canceling before approval, selecting a different account, response order, reopening, the Activity row and restoring both claims.
- Ran lint, typecheck, the web export and the full two-person browser test after the interruption. Both refunds passed and there were no console errors or failed requests. Updated the guidance on marks to reflect the owner’s revision.

## December 13, 2026 · Part 1 · Bank choices and write-up

- Revised the choices after the owner allowed real marks. The blue [Chase octagon](https://www.chase.com/etc/designs/chase-ux/favicon-120.png) and red [Wells Fargo WF](https://www17.wellsfargomedia.com/assets/images/icons/icon-normal_128x128.png) are the icons linked by the banks’ own sites. The app loads local copies. Each appears alongside the name in the picker and matches the receiving bank in the answers and on the receipt.
- Both institutions are in the Fed’s [early adopter list](https://www.federalreserve.gov/newsevents/pressreleases/files/other20230720a1.pdf). The sample accounts and eligibility are fictional. Kept the bank without instant access invented. Kept agency names and the existing agency icons. A federal seal that small would tell the reader less than “IRS” or “Treasury’s Fiscal Service”, and the Fed operates the service without taking a separate turn here.
- Added the claim, receipt and Activity to the write-up and the walkthrough. Refreshed both wallets and the wallet with a pass. Used 780 × 1688 WebP captures at 2× like the existing screen images. Inspected the new section at 1440 and 390 and the refund at both phone heights. The write-up separates Digital Payout today from the proposed IRS experience.
- Re-ran lint, typecheck, web export and the two-person browser check. Jordan chose Wells Fargo, Casey chose Chase and both deposits matched the receipt and Activity.

## December 13, 2026 · Part 2 · Behavior audit

- Reproduced six problems with the original paths in the browser. Decline did exactly what Close did. Closing Mia’s request after the approval stamp left it unclaimed. Adding Alex twice left two active grants. Removing and reissuing the same phone copy reused its history key. The checker’s Done returned to the code screen, so ending a showing took two Done taps. Casey’s driving proof showed Morgan even though the license still reads Whitfield.
- Found a new interaction with the refund. End a share while the bank answers, wait for the deposit, then press Undo. The receipt still said Deposited but the restored Activity list lost the payment. Undo must only affect the access it ended.
- The original accessibility tree on Share included the Wallet cards. End controls measured 24 × 18 on the web, and I could not tell an unchecked switch from a checked one by its accessible state. Keep testing these separately from the visual review.

## December 13, 2026 · Part 2 · Access and history

- Derived delegates, caregiver links and phone copies from the same active entries shown in Activity. Each grant and copy gets a unique entry. Ending access takes effect on tap even if the screen closes during the fold. A stale Undo cannot restore the rest of the wallet.
- A delegate who already has access is marked Active. The remaining person can still be invited. The sample now shows the acceptance that makes the grant active and reads it from the wallet, without names or terms in the URL. Kept the existing instant simulation. A real invitation and sign-in are outside this prototype.
- Gave each End control the person or card name and a 44-point area. A phone copy now waits for the issue step before offering Done. I checked the delegation and phone screens at 844 and 664. The term still needs to be brought into view in the layout pass.
- Exercised the timing of a deposit and Undo, ending a caregiver link and switching tabs immediately, both grants, ending all and restoring access, and two cycles issuing and ending the same copy. All targeted checks passed.

## December 13, 2026 · Part 2 · Requests

- Replaced five separate answered flags with the outcome in Activity. Close leaves a request waiting, Decline records “Nothing shared” and takes it off Share. A parent can still start a new claim from Family. The license, passport and CAC read the same outcomes. Removed a disabled traveler-number button in favor of the booking result.
- Requests use the same answer sequence as the other checks. The last answer records success before the stamp appears. A working Done lets a person leave then, and the original automatic return still works if they wait.
- The browser exercised every decline, a later claim and immediate Close, three and four tax items, immediate Done and reset for both people. Inspected the claim in progress, stamped, and on Family and the decline log at both heights. Casey’s completed booking needs to come into view at 664.

## December 13, 2026 · Part 2 · What a checker sees

- The license, including a card picked up by hand, the phone copy and the driving and whole-license proofs now read the printed name. Casey is still Casey Morgan on the passport, military ID, verified identity and refund. An address change also leaves the license address alone.
- Made the code explicitly unscannable in the prototype. The two sides use one expiration time. A displayed code renews, a completed check expires, and leaving clears the showing. One Done returns to the card that started it. A direct visit without a showing no longer invents a veteran proof.
- Corrected age, citizenship and parks hints to account for the photo. The minimal parks proof no longer adds a vehicle fact. A photo switched off in the employment or veteran proof is listed among the things kept private.
- Drove the proofs from Share, both CAC number choices, both pass modes, passport modes, Casey’s license and its copy. Used the browser clock to advance past expiration and checked the absence of a green confirmation and photo. Reviewed both heights. The long optional CAC line and a short checker’s last row need layout work.

## December 13, 2026 · Part 2 · Family

- The Social Security cards and active Trump Accounts inside Family looked like credentials but could not open. Added a small read-only view for each showing the child, the verified parent and their authority. No balances, Social Security numbers or financial account details are exposed. Opening these views does not create a share.
- The same row opens from the new-child confirmation. After the last sample child is added, Add goes to Family and a working Done replaces a permanently disabled offer.
- Checked Sam, Mia, Leo and Avery, including the route from Delegates, an unclaimed account, canceling a records check, opening a card from the confirmation, and both paths back to Wallet. Inspected the results at both heights. The tall screen still scrolls too far when Leo is added and the gold needs stronger contrast.

## December 13, 2026 · Part 2 · Navigation and settings

- Walked the second address from the printed license through cancel, pending mail and confirmation. Checked each copyable card in the phone list, two copies of Verified person, ending all, opening Delegates from VA, canceling a grant, the TRICARE grant and undoing access.
- Muted sound, replayed the opening, approved a refund and switched people while the bank was answering. Checked for a late deposit in the other wallet, then turned sound back on. The browser logged no sounds during mute and the next toggle played.
- Split the original long, nested test into named walkthroughs with shared browser actions and a repeatable `--case` option. Kept the original tap, drag, sound and screenshot coverage. The default still runs the entire suite.

## December 13, 2026 · Part 2 · Contrast and small controls

- Sampled the actual backgrounds under rendered text on the web build. The selected tabs were about 4.3 to 1. Small labels on the green, teal, khaki, rust and gold cards fell below 4.5 to 1. Darkened the lightest card colors and the steel behind the tabs, softened the printed highlight and raised small labels from 10 to 11 points. Kept the materials and card colors recognizable.
- Strengthened radio outlines, switch tracks and chevrons, enlarged tab labels, and changed disabled approval to a neutral button with a lock instead of fading its text. An explicit null haptic now stays off. Across 18 follow-up views, the lowest sampled small text measured about 5.2 to 1. These are screen samples against textured backgrounds, not a conformance certification.
- The End all and Undo controls had text-sized targets. The switch target was the height of the track. Gave each at least 44 points. Gave Undo its own space above the pocket, so the message cannot cover the next row. The original timeout was 4.5 seconds. Now it stays until leaving or ending something else.
- Looked at both phone heights with an active and a returned phone copy, before and after Undo. The check exercises a quick Undo while a row is folding, a delay longer than the old timeout, a refund arriving mid-change and leaving without undoing.

## December 13, 2026 · Part 2 · Fitting the content

- At 390 × 664 the access date, delegate term and new pass could be below the fold while Approve was still visible. Moving the tab titles into the short top bar, tightening the spacing in sheets and shortening the hint lines made room. The pocket still holds the actions. Long lists still scroll.
- Removed identifiers labeled “Logged as” that did not occur anywhere in the log. The request now points to Activity. Kept the date or scope next to it. The wallet now counts an account for Mia among the cards held only after approval. The Family card no longer shortens “Records from” to a partial word.
- The first short-screen check failed because the explanation below the delegate term missed by nine points. Removed the redundant Who heading on short screens. The revised check passed for terms, the pass offer and the seven-card pocket. With six cards, each strip now shows 41 points at 664. With seven it shows 35. Both previously showed 28.
- Put the new-code countdown on a centered line by itself and moved the checker’s timer into the header for a long proof. Looked at the extra DoD number, full passport, new child and pending address at both heights. The browser variant of the full passport check still puts the last fact in the fade. The short disclosure screens also need more room to show their next row.

## December 13, 2026 · Part 2 · Code and disclosure previews

- Combined the simulated browser bar, remaining time and Sample stamp into one row where space is tight. The full passport check now shows all five facts in both modes before scrolling. Even the short preview still names the issuer.
- Used the existing compact card on the short license, passport and parks screens. That leaves the disclosure rows and the car rental request in view. The printed address stays just below them, reachable by scrolling. Kept the reminder about a passport’s expiry as a proposed reminder.
- Looked at both checker modes at both heights and added assertions for the rental request, the browser address and the last fact in the longest proof.

## December 13, 2026 · Part 2 · Focus and control states

- Found that a person tabbing through the web wallet could reach hidden panels and move the strips out of the pocket. The first visit to Share also replaced the button under keyboard focus. Used the tab’s name for its key, kept one active panel, sized each pocket button to its strip and put the strips in reading order after a drag.
- Added a two-tone focus ring to buttons, tabs, switches, radio choices and the desktop link. Looked at it on light sheets, dark cards, denim and the tab bar at 390 × 664. Screens now have a named region, a single level-one heading and level-two section headings. Returning to a screen restores its opener if still present. Loading and error fallbacks also carry the concept mark.
- Made a role and a label required on Tap. Kept locked approvals focusable to explain what is missing. The browser’s disabled button previously lost focus during the transfer and suppressed the blocked-claim feedback. The busy state now ignores another press, keeps focus through Done and reports the change to readers. Verified that a second Enter does not send again.
- Followed the keyboard path through both directions on tabs, Home, End, Space and Enter on switches, the deposit account radios, Close and the checker. Inspected the accessibility tree, including the disabled states. In touch emulation at both heights, scrolling from the license, opening after a lean and carrying out a refund worked. Canceling a drag still committed the move. Next up are cancellation and an alternative to dragging.

## December 13, 2026 · Part 2 · Moving the cards

- Added Arrange cards in Account to let someone move a card with a press or the keyboard. Each arrow has a 44-point target, a name and a boundary state. The hint announces the new place. The list, the tab order, the edges above the pocket and the drag gesture use the same order. Kept the wallet itself free of more controls.
- A canceled touch moved Family one place and changed the next drag. Reproduced it with a Chromium touch sequence, put the card back in its original slot on cancel and repeated the sequence. Tested a successful drop, a carry out, and scrolling with a finger starting on a full-size card.
- Looked at Account and Arrange cards with four, six and seven cards, including keyboard focus on a moved card. Tested moving one card from last to first and back, changing the order for Casey and starting over separately for both people. The seventh card puts the short Account hint right against the pocket. Allow more space on the next pass.

## December 13, 2026 · Part 2 · Motion, sound and touch

- Compared the same opening, press, drag and transfer with and without the browser’s reduced-motion setting. The opening already respected it, so kept the shared springs. A press still jumped about 19 points and the held strip grew and rotated. In reduced motion it now stays 350 × 41 at the short size, follows the finger without tilt and opens without an extra lift. A static clock takes the place of moving progress indicators. The three answers still arrive in order.
- The motion check also looks for animations while sending. Aligned the feel of Done with Back, kept the confirmation sound and haptic on the result, and let a new press interrupt the moment when a dropped card was settling. Moved the last custom spring settings to the shared presets.
- The shorter introduction and spacing on Account and Arrange cards leave room for the hint above seven cards. Verified the position message after moving the parks pass. One new clock was obscured by the glass on the primary button. Confirmed the shared icon needs to sit above its gradient.

## December 13, 2026 · Part 2 · Shared screens and export

- Brought the repeated history checks under `closeFlow`. It goes back to the actual origin and uses a typed fallback only when there is no history. Share now opens the route already defined on the card. Removed its duplicate path strings and the type escape.
- Reused `CredentialCard` across the in-person proofs, disclosure screens, family confirmation and phone copies. It reads the printed name and fields from the same definitions as the pocket. Split the browser frame and route list out of the startup component. A font error can now fall back instead of leaving the startup screen indefinitely.
- Imported the five Public Sans cuts used by the prototype. The prior import exported 18. The build folder went from 4,108 to 3,288 KiB. Compared the wallet, passport, license, veteran, federal ID, military ID, Casey’s license and its phone copy before and after. The static clock now sits above the blue gradient.
- Used axe-core 4.14.1 from a temporary folder as a second opinion. It found missing labels or landmarks, a generic photo placeholder with a label, several button names and galleries that a keyboard could not scroll. Also inspected the visible text because the scanner ran text from two rows together. It cannot measure many textured backgrounds.

## December 13, 2026 · Part 2 · Names on controls

- Gave the pressable Verified person card one name containing the fields it shows. Kept the illustrated face separate from the button in the pocket too. Separated adjacent words across lines, included the initials on Account and the state of a phone copy in its label, and gave the sample photo a role.
- Checked the single main landmark, heading levels and control names in the browser. Repeated the keyboard and touch paths, then lint, type checking, export and the full web run. No errors or failed requests. Axe found no violations in the 18 prototype states sampled or in the desktop frame. The write-up still needs keyboard access to the pictures in a narrow window.

## December 13, 2026 · Part 2 · One answer at a time

- Found a brief mismatch between the bank saying Received and the screen still saying On its way. Commit the receipt on the last answer. Gave that event and the later, settled action separate names so a delay in the animation cannot delay the record.
- Removed the second flags for a parks pass and an added child. The cards and the family list already answer those questions. Split request choices and terms into named components. The switches, the checks and Activity now use the same set of chosen items.
- Added a test for the unknown route and its way back in the running app. The static 404 page still sends a fresh link under the prototype back to its start. Checked for unlabeled controls and fields that would accept personal data at each recorded step. Lint, type checking, export and the full check passed. No failed requests or console errors.

## December 13, 2026 · Part 2 · Reading it from an agency

- Distinguished signing in from proving identity with [Login.gov](https://www.login.gov/what-is-login/). The agency keeps its record and the wallet would hold a signed answer. A request can be for one use. Activity lists answered requests, presentations and payments. Clarified the five-minute demo’s return paths and reset.
- Removed the claims that any camera can read this sample or that a screenshot cannot fool anyone. Kept the proposed checker on the other person’s phone. Named the unanswered questions about replay, lost phones, photo permissions, custody, delegated access and mistakes in payments. Two records agreeing on a dependent would not by itself settle authority.
- Linked the [physical IDs TSA accepts](https://www.tsa.gov/travel/security-screening/identification), [how military travelers use their numbers](https://www.tsa.gov/travel/tsa-cares/military-travelers), [free passes in person](https://www.nps.gov/planyourvisit/veterans-and-gold-star-families-free-access.htm) and the [IRS election form](https://www.irs.gov/forms-pubs/about-form-4547). A Defense travel page rejected a link check, so used TSA’s own explanation. All seven public references returned HTTP 200. Kept adoption, eligibility in a bank account and the role of the wallet hypothetical.
- Grouped the long list of caveats into questions. Compared the desktop opening, refund and questions at 1440 and the narrow page at 390. Added focus to galleries only where pictures run off the edge. In Chromium all 13 could be read both ways with arrow keys at 390. Checked overflow from 320 to 1800 including 900 and 901. The page follows reduced motion. Axe reported no violations at either review width.

## December 13, 2026 · Part 2 · More comparisons

- Added five states of existing screens at both heights using a temporary export of the original committed prototype from `8d55141`. The 59 initial screen captures at each height are unchanged. These extra frames show a claim in progress and on approval, and Casey’s checkpoint code with the optional number, the result and its expiry.
- Checked all ten images. The old short-screen check still showed a confirmed credential after expiry, with the word Expired below the fold. The claim also kept a disabled Decline beside a button marked Approved that did nothing. The corresponding screens now hide expired facts and let the person leave with Done.

## December 13, 2026 · Part 2 · A second pass at both heights

- Reviewed 77 states at both heights. Sampled text over the actual gradients and denim. Found Casey’s address too close to the edge and two low contrast labels under the fade. Reduced the fade to 8 points and left space on both sides of the fixed hint.
- Moved the address link into the license details. A hidden address stays out of the preview until the person chooses Whole card. Compare addresses still opens the current address and letter flow. Condensed the parks pass details into a note. The payment explanation fits before approval on both sizes, even after adding the pass.
- At 390 × 664, kept the Verified person title, name and seal. Strips grew from 41 to 44 points with six cards and from 35 to 40 with seven. Kept room between cards and controls at the densest size. At 390 × 844 all seven get 44. A swipe from a hard-coded distance now landed at the front of the pocket. Compared frames from a reorder and a carry, then tested release above the pocket and the actual route. Also tested vertical scrolling starting on the card at 390 × 568.
- Repeated the short, touch and navigation checks individually, then lint, type checking, export and the full browser run. No failed requests or console errors.

## December 13, 2026 · Part 2 · Following the demo

- Checked the instructions against the tested routes. After adding Leo the demo now goes through See your family and back to Wallet. After the refund it opens the receipt and Activity. The switch to Casey calls out the second sample amount. Linked the browser check’s setup commands so a reviewer can run the walk-through from the committed build.

## December 13, 2026 · Part 2 · First frames and resizing

- Checked the first frame with reduced motion. The license started out invisible at 421 points and jumped to 401. A bank choice also had a blank first frame. Added `useArrival` for the entrances, stamps, card edges and answers. Reduced motion starts in the final position at full opacity. The browser test checks the bank choice on the first frame.
- Stepping through the motion clip found Age written in white for one frame before the blue selection appeared. Sized the selection from the number of choices and required the group label. Checked the background and selection on the first frame at both heights, then switched to Driving, Whole card and back. The widths and left edges matched in each case.
- The check for No instant deposits sometimes ran just as the viewport went from 844 to 664. Reproduced it by recording the label and its scroll area on each frame. For one frame the browser had the shorter viewport and the app still had the taller layout. Replaced the single measurement with Playwright’s check for the full label inside the viewport. Ten changes of height passed in a row. The short, touch and arrange cases passed too.
- Free space dropped below 3 GB during an earlier check. Stopped, removed my temporary dependencies and resumed after space recovered. Kept the build tools and test browser on disk in turn. Used the versions and integrity hashes from the lockfile for the web build, leaving out platform files and source maps. Removed this temporary `node_modules` after export. No dependency or lockfile changes.
- Ran lint, type checking, web export and the complete 12-case browser check on the final app. No console errors or failed requests. Also ran two negative tests in separate local browser sessions. An injected console error and a wallet card still marked Sending after the deposit each made the checker exit 1 with the right failure.

## December 13, 2026 · Part 2 · Final visual review

- Matched all 64 original phone views at each height and added 13 new ones. Reviewed the 77 at 390 × 844 and 390 × 664, the write-up at 1440 and 390 and the framed desktop wallet. Repeated the captures on the final build and compared every image that changed. All 38 write-up screens are 780 × 1688 WebPs. Checked the concept mark on the captures against the original.
- No ellipsized labels or wrapped pocket hints in the recorded views. Share and Activity can scroll. Kept their full history and choices instead of squeezing every row into one screen. All 13 narrow galleries could be read in both directions with the keyboard. The “Open the prototype” link worked at both widths.
- Axe reported no violations in 74 settled views at each height, on the page at both widths or in the framed app. The three brief states during a transfer or a claim were checked visually. The scanner could not resolve contrast on textured backgrounds. Sampled 1,508 text runs at the taller height and 1,381 at the shorter height against the rendered backgrounds. None fell below the AA threshold for their size. Sampling alone cannot establish conformance.
- The browser tests use Chromium and simulated touch. I did not verify iOS or Android builds, a physical phone, VoiceOver, TalkBack, real haptics or device audio. The sound check records which sounds the browser starts. A fresh Pages deep link still goes to the beginning. The sample wallet lives in memory. No real scanner, notification, identity, child record, bank, payment or phone wallet is involved.

## December 13, 2026 · Review

- Opened [pull request 3](https://github.com/slavingia/gsa/pull/3) from `astra-instant-refund` into `main`. GitHub rendered the 161 pairs and 28 new stills in the draft at width 260. The original article images use the base commit. Additional before views use the commits containing the captures of that build.
- Recorded the refund from opening the card to reading Activity in 9.44 seconds. Compared the same reorder and carry with and without reduced motion. Stepped through the first frame of the license and checked the Undo clip. The four GIFs are in `.github/pr/3/`. Kept the browser’s sample mark in every frame.
- Shut down the temporary servers and removed the browser, build dependencies and caches used for the review. The GitHub Pages configuration and the other branches are unchanged.
