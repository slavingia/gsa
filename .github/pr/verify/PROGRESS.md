# A wallet for Login.gov · State mobile ID

## December 13, 2026 · Before

Started on `astra-utah-verify` at `a598e98bc905f7e352d24a52d7fcf891038f1b17`, the head of `astra-instant-refund`. Read the guidance, earlier log and demo, data, store, opening and pocket, requests, license, presentation, checker and phone copies. Checked the Expo 58 reference. Initial space was 4.8 GiB free. The working tree including dependencies was 263 MiB. Browser tools and caches live in a temporary directory.

Captured the unchanged committed build on a high loopback port. `before/` has 131 views each at 390 × 844 and 390 × 664, including all 77 states from the earlier audit, both people, every route, phone copies, cards held up from the pocket, transient decisions and expiry. Used Chromium with reduced motion for settled frames. Compared the concept pill with Wallet across all 262 captures. No missing marks, console errors or failed requests. Also captured the desktop frame and the article by section at 390 and 1440. Left earlier work untouched.

The generic license says State DMV, and the app compresses its face to 350 × 112 on a short screen. The previous request and checker patterns already have terms, consent, an expiring view and a single return. Keep those, the opening and the drag mechanics. The static site sends fresh deep links back to the beginning, so use a query on the root of the exported app. The default branch serves Pages and will not change here.

## December 13, 2026 · What to show Utah

- The [Utah Driver License Division](https://dld.utah.gov/utah-mdl/) says its mobile driver license program ends January 1, 2027. [State-Endorsed Digital Identity](https://sedi.utah.gov/residents/) is a separate effort. Model an existing holder in December 2026. No sign-up pitch or claim of integration with either program.
- [GET Group North America's Utah listing](https://play.google.com/store/apps/details?id=com.getgroupna.mdl.app.utah) shows GET Mobile ID, a circular portrait on ice blue, a DLD seal, a navy share bar and selective views. [Utah](https://dld.utah.gov/mdl-usage/) identifies ISO 18013-5. The proposed online handoff is distinct. Use [ISO/IEC TS 18013-7:2025](https://www.iso.org/standard/91154.html) for remote context and [OpenID4VP 1.0](https://openid.net/specs/openid-4-verifiable-presentations-1_0-final.html) for an example query. Do not assert that GET implements this profile.
- [NIST SP 800-63A-4](https://pages.nist.gov/800-63-4/sp800-63a.html) §§2.2, 4.2 and table 6 list an mDL as a possible example of SUPERIOR evidence. One qualifying piece can satisfy the evidence count. IAL2 requires more, including trust chain, attribute and holder checks. A license number can be the government identifier. Assume a validated account contact. Never infer certification from a test signature.
- [Login.gov](https://www.login.gov/help/verify-your-identity/accepted-id-type/) lists selected mobile IDs and wallets. [IRS](https://www.irs.gov/help/creating-an-account-for-irsgov) lists Login.gov as a sign-in provider. The proposed one-tap request and required level are sample service choices. [TSA](https://www.tsa.gov/digital-id) describes QR and tap for eligible digital IDs at participating checkpoints and still tells travelers to carry compliant physical ID. The proposed Login.gov attestation would need separate acceptance.

## December 13, 2026 · Test issuer

Generated an ephemeral P-256 signing key and a separate device key. Kept only public material, an original illustrated portrait, six synthetic fields, salts and the test signature. The small encoder rebuilds tagged issuer items, SHA-256 digests, a mobile security object and the [COSE Signature1 input](https://www.rfc-editor.org/rfc/rfc9052#section-4.4) for that fixed fixture. The time check uses December 13, 2026 inside the story. It is deliberately not a general mdoc reader. No certificate, trust list, revocation service, device proof, real biometrics or state connection.

Ran four Node tests including changed or additional attributes, altered portrait, salts, device key, signature, wrong issuer and date bounds. Separately decoded the bytes with cbor2, recomputed all six digests and checked the signature with Python cryptography. All passed. Lint, typecheck, web export and all 12 existing browser cases passed without errors. This isolated test code leaves the export byte-for-byte unchanged until the screens use it.

## December 13, 2026 · Jordan verifies and signs in

The root and `?start=utah` start with Jordan Rivera, an existing Utah mobile license holder. `?start=verified` preserves the previous opening. The round account control switches starts. Start this wallet over clears proofs, decisions and order and returns to the familiar verified sample with the same sound and vibration settings. No state survives reload.

Modeled the GET Mobile ID approval, a browser check of the six signed fields, a sample selfie with no camera, and separate replies before the verified card drops in. Ten seconds is a design goal. A failed signature blocks continuing. Sign-in to the IRS online account is the first action, with one approval and a receipt. It shares a name, account link and verification level, never the underlying license, portrait or tax return. The license has a made-up number and Utah address. Used [ICAO TD1](https://www.icao.int/sites/default/files/publications/DocSeries/9303_p5_cons_en.pdf#page=10) geometry, 85.60 × 53.98 mm with 3.18 mm corners. Kept the art at screen scale. The age view hides the printed address, license number and birth date.

Used Utah’s [DLD seal](https://secure.utah.gov/dlexams/images/logos/dld-logo.png), the [GET Mobile ID app icon](https://play.google.com/store/apps/details?id=com.getgroupna.mdl.app.utah), [Login.gov icon](https://www.login.gov/apple-touch-icon.png), [IRS logo](https://www.irs.gov/themes/custom/pup_irs_barrio/logo.svg) and [TSA mark](https://www.tsa.gov/profiles/tsad8_gov/themes/custom/tsa_uswds/logo.svg). The portrait and decorative lines are original. No state image of an ID or functioning barcode.

Reviewed the consent, signature, selfie, replies, new wallet, IRS and license views on tall and short phones and the desktop frame. Shortened the sample address and tightened the short consent view after finding overflow. Scoped the age privacy check to the active screen. Lint, typecheck, export and all 13 browser cases passed, including decline, withheld fields, failed signature, reset, the preset opening, touch, dragging and keyboard navigation. The other ways to verify and Casey’s entry point follow the Utah milestone.

## December 13, 2026 · At the checkpoint

Added Share → TSA checkpoint. One choice shows a non-scanning QR illustration. The other acts out a contactless tap without sending an NFC signal. Both lead to an officer’s reader with a photo, name and birth date. Its 60-second limit clears the view. The wallet’s local receipt names the fields and method. The reader’s no-retention rule describes this proposal only. TSA would need to accept a Login.gov attestation. Kept the reminder to bring physical ID.

On 390 × 664 the first version pushed the reminder below the fold. Removed a redundant heading and shortened the directions, then checked both methods, the reader, expiry and Activity on both phone heights. The first receipt assertion counted the background Share tab. Now it checks the exposed Activity tab. Ran the whole sequence with taps in WebKit and with a mouse in desktop Chromium.

A Pages build hardcoded to `/gsa/prototype/` could not show a branch preview. The post-export step derives the prefix from the browser’s own bundle URL, keeps the index relative, re-hashes the entry and fails if Expo’s expected paths change. Tested navigation and Web Crypto under a long commit-style prefix. No change to Pages, repository settings, hosting secrets or default branch. Use the root URL with its query, since this is a static single-page export.

Lint, typecheck, export and all 14 browser cases passed with no console errors or failed requests. All four signature tests passed again.

## December 13, 2026 · Keyboard and cancellation

An axe-core 4.14.1 scan at 390 × 664 found one keyboard problem in the field list. A long panel with no tappable children needed a tab stop. Added an optional named scroll group for the web and a test that uses End to reach the standards. A second scan across 16 verification, IRS, checkpoint and license views found no automated WCAG A/AA violations in those views. Walked the full path by keyboard, tried touch at 375 × 667 with motion and 390 × 664 with reduced motion, and checked the scrolling layout at 320 × 568.

Added browser cases for missing Web Crypto, clear simulation labeling and leaving before the last reply. Cancellation kept the wallet empty after the timers elapsed. A separate loopback check of the full flow in WebKit and Chromium saw only local static GETs, no camera calls, POSTs, cookies, web storage or IndexedDB entries. Hosting services can have their own data practices.

The public app at `e3aaefe` loaded on rawgit.hack after its separate confirmation page. Matched its index and JavaScript to the commit and walked both starts, verification, IRS and both checkpoint methods over HTTPS. The confirmation page includes ad and measurement requests unrelated to the wallet, so look for a cleaner link before sending it.

The rebuilt export passed lint, typecheck and all 14 browser cases, including the new keyboard, fallback and cancellation checks.

## December 13, 2026 · A link to the actual branch build

Tested [HTML Preview](https://htmlpreview.github.io/) as a second way to read the public files. It fetches the commit from GitHub, runs the JavaScript inline and sets the document base to the raw file. The first test lost the asset base and a second tried to write history under a different origin. The export now separates the asset path from the current page’s navigation root when the bundle is inline. A new loopback case loads the exported bundle into its own document with a second origin for assets, checks the signature, closes and verifies the exact original URL. The usual Pages path and direct commit prefix still use the same origin.

With the local bundle substituted for the public test in the browser, Safari’s WebKit engine at phone size and Chromium at desktop size completed verification, IRS sign-in, both checkpoint methods, reset to unverified and return to the verified preset. Review of animation frames found the concept pill throughout and confirmed the verified card lands before the pocket fills. These are browser tests, not hardware or identity assurance tests. Check the exact published files before choosing the share address.

Lint, typecheck, export and all 15 browser cases passed, including the inline preview and the original Pages mount.

## December 13, 2026 · Utah contrast and code review

The public HTML Preview of `6f124c5` passed the full Utah walkthrough in touch WebKit and desktop Chromium. Compared the HTML and bundle from GitHub with the local commit. All five weights of Public Sans loaded. Both browsers opened the app directly, with no confirmation or ad page.

For a pixel check, measured the declared text color against the rendered background with the glyphs hidden. The small Class label over the license ghost portrait fell to about 4.0 to 1 in places. Darkened the blue labels and reviewed the opening, full license and phone copy again at both heights. The lowest sampled contrast for Class was 5.42 to 1 across those six views. Kept the portrait and pattern.

Used ZXing-C++ on 66 walkthrough images and 25 live QR frames at double device scale, including automatic and manual renewal. None decoded. The checker expired and the session recorded just one disclosure. This is an illustration, with no encoded personal record or hardware transfer.

Also observed the actual local Web Crypto calls in Chromium and WebKit. Each computed six distinct SHA-256 digests and verified the same signature input as the independent CBOR check (input SHA-256 `6654831b2c9e60e605c5c4baa4a79bb9ed9aa2c03c2bb1f47fe35faa71801db9`). Both returned true. This verifies only the fixture.

The final color adjustment passed lint, typecheck, web export and all 15 browser cases with no console errors, wrong outcomes or failed requests. The exported JS matched the build used in the visual check.

## December 13, 2026 · Milestone for Utah

**[Open the unverified Utah sample](https://htmlpreview.github.io/?https://github.com/slavingia/gsa/blob/9914cecc8dad4a66334a03f5b7ea6950cbf3a806/prototype/index.html)**

Use the full link above. HTML Preview reads this public repository’s committed web build at `9914cecc8dad4a66334a03f5b7ea6950cbf3a806`. It is a third-party viewer. Share the entry URL, since refreshing a nested route requires a static host with a fallback. Both the published index and JS matched the commit byte for byte. At the root of a normal static mount, use `prototype/?start=utah` or `prototype/?start=verified`. Pages still serves main. We did not change it.

Start with the Utah button, review what the sample app would disclose, use the illustrated selfie, open the wallet and approve the IRS online account request. Share → TSA checkpoint shows the QR or tap, followed by the officer’s reader. The round JR control also opens the already verified example.

Verified the public link in WebKit with touch at 390 × 664 and desktop Chromium at 1440 × 910. Viewed the screenshots and checked all five font weights, the test signature, the IRS success state, QR, tap, both reader views, return to unverified and the verified preset. No failed requests or browser errors. This link stays fixed as the rest of the branch changes.

## December 13, 2026 · Still surfaces

The owner asked to remove the shine throughout the project. Found a new-card sweep in the stack, an entrance sweep and finger-following glare on full cards, and a repeating band over codes and contactless presentations. Removed all three layers, their animation state and timers, the extra tilt-driven cast shadow and unused imports. There is no replacement effect. Kept the card springs, static depth, drag feedback, stamp and code renewal. The pending new card still triggers one tick and haptic at the same moment. It now clears as soon as they fire.

Updated the motion guidance, demo wording and pass caption. With motion enabled, retook and inspected the lift, lean, release, code and new-pass frames at both heights. Compared pixels from the license, QR face and pass strip at two instants in each former sweep. All six pairs matched exactly. Pickup, return and the single new-card tick still appeared in the browser sound log. Hardware vibration was not tested. Retake the full set and published images on the final card designs. The earlier Utah link stays pinned to the requested milestone. The owner is arranging a separate preview and draft PR.

Lint, typecheck, web export and the full browser suite passed with no errors or failed requests.

## December 13, 2026 · Who could use this

Checked each of the 24 states with an implemented mobile license on AAMVA’s map against program pages. Recorded links, the population for each and the calculation in [SOURCES.md](SOURCES.md). The 52.3% outside is a geographic estimate for the 50 states and DC, including children. Actual enrollment, wallet support for online presentation and access to devices are unknown. Puerto Rico has a program too, outside that denominator. Did not count a waiver or pending legislation as public issuance.

North Carolina plans a spring 2027 launch, so keep Casey in Fayetteville and offer a passport in Casey’s current name. The other routes will be short simulations. Login.gov currently asks for an SSN and advises people without one to contact the agency. The IRS limits ITINs to tax use. Do not assign one to either sample person or treat one as proof of identity. Confirmed the owner’s draft is [PR 5](https://github.com/slavingia/gsa/pull/5), stacked on `astra-instant-refund`.

## December 13, 2026 · The other ways in

Added the state list and four short alternatives. The sample passport, non-driver ID, Post Office visit and proposed review without an SSN show their limits before trying them. They have no hardware scans or agency integrations. An assumed success opens the same fictional wallet, even when the example deliberately avoids using one of the documents inside. The name source on the no-SSN path reflects agency review. See [the evidence and policy sources](SOURCES.md#identity-proofing).

The unverified round control now switches between unverified people. `?start=casey` opens Casey Morgan directly. The default and `?start=utah` still open Jordan. The verified preset, fresh verified wallet on switching people in the preset and settings survive. Casey now has an original illustrated portrait across the samples, a North Carolina Class C license under the earlier name Casey Whitfield, and sample addresses in Cary and Fayetteville. This keeps the older-name example without suggesting an available North Carolina mobile license. Removed a leftover unused import reported as a warning after the light removal.

Looked at all four walkthroughs, approvals, Casey’s IRS, TSA and license views at both heights. The first state list hid its last two rows on a short display. Tightened the rows and tested all 24 names in view and the source note by keyboard. The alternatives case verifies each path for both people plus cancellation, a declined IRS request and proof history. The main demo now continues from the actual Utah and passport openings. A first test tried pressing nested text on the verified card. Switched it to the card’s accessible button. All eight alternative walkthroughs passed. Checked the starts and flows in WebKit and the new views in axe-core, which reported no A/AA issues on the tested screens.

Lint with no warnings, typecheck, export and the full browser suite passed. No failed requests or browser errors.

## December 13, 2026 · Coming home

Checked the [current CBP names and steps](SOURCES.md#at-the-airport). Added a short, traveler-initiated example beside the U.S. passport and in Share. Jordan lands in Salt Lake City, Casey in Charlotte. The two-hour scenario fits CBP’s air window. The wallet compares illustrations locally in a simulated match, lists what would go and waits for an explicit tap. Neither a camera nor a border system is involved. No actual forms, machine-readable receipts or admission decision. The final view points to a physical passport, confirmation photo and officer inspection.

The airline request remains separate. Activity lists categories and the sample arrival, with no purchase or photo. Closing before sending creates no receipt. Reopening after sending cannot double-submit. Starting the wallet over clears the result. Reused the photo comparison panel for Utah and travel. The [CBP seal and wordmark](https://www.cbp.gov/profiles/cbpd8_gov/themes/custom/cbpd8_gov_theme/CBPwSealwhite_225x69.png) are from CBP’s own masthead.

Inspected the passport, declaration, review, result, Share and Activity at both sizes. The extra passport actions can scroll on a short phone. Revisit their fit with the booklet proportions. The browser case passed for both people including cancellation and repeat visits. The axe-core scan reported no A/AA findings on the tested views.

The full export passed lint, typecheck and the complete browser suite with no failed requests or console errors. During that run free space briefly fell to 2.2 GiB. Stopped new writes, reported it and checked repeatedly. Removed my own temporary browser, caches and old trial captures. Resumed after readings of 3.8, 4.3 and 4.9 GiB, with a free-space check on subsequent writes. The repository including dependencies was 296 MiB.

## December 13, 2026 · Measuring the documents

Audited both pockets, carried and opened documents, phone copies, source tiles, family records, claims, agency receipts and the checker. Recorded the [proportions, material and marks](SOURCES.md#shape-and-material). Older faces shared one container even when it changed shape between screens. The passport is a booklet in this inventory. Did not add a passport card. The veteran card uses an ID-1 shape by analogy. GPO specifies that the park pass is rounded but gives no radius. The paper size for Social Security is an inference from perforations and a check against the aspect of USCIS’s illustration. Corrected the earlier ICAO link to the current publications folder.

The original people, personal details, amounts and relationships stay fictional. Kept Casey’s earlier name confined to the older license and checks drawing on it. No reproduced document photos, valid barcodes or real account numbers. The artwork uses flat vector detail, fixed light and shadows on the whole card. The animated sweep stays removed.

## December 13, 2026 · Drawing the wallet

One geometry function sizes each face, its corners, miniatures, and visible edges. The same renderer now paints a document opened, held, in the pocket and copied to a phone. Employee and military badges sit sideways in the pocket and stand upright when opened. The traveler number appears on the airline request without a printed number. The checker’s source icon follows disclosure choices, including the choice to hide a federal employer. A CAC check keeps the service branch private. All agency artwork is local. The [source list](SOURCES.md#where-the-marks-came-from) covers the reused and new marks.

Reviewed trial images. The first short layout pushed the park gate disclosure out of sight, the passport copy cut off the bottom line and the military number consent lacked space for its final hint. Fixed these, restored the blue printed band on the Social Security paper and lines on the contact pads, and brought the employee switches into view. Moved the release hint above a carried document so it clears the printed issuer. Restored the Login.gov icon on small opening cards. Darkened the passport labels after measuring less than 4.5:1 for the expiration label over the landscape. In the new render all tested foreground labels on the open pages and copies passed the sampled contrast check.

The new shapes case opens and copies documents at both phone heights and checks their ratios, corners, text bounds, selective previews, the employer switch and the seven-card pocket while IRS approval is still pending. The first complete run found one outdated expectation about keyboard focus. The correct card received focus and now reads its full terms aloud. Kept the exact assertion and updated it to include the new text.

Lint, typecheck, export, the 18-case web suite and four signature tests passed. No browser errors or failed requests. Tested touch dragging, cancellation and scrolling. With motion enabled the card, code and settled pocket comparison regions showed zero pixel differences across two frames at each height. Observed lift, lean, return and the expected sounds. No device haptic test.

## December 13, 2026 · Review before the IRS handoff

The first phone copy capture matched “Added” inside “Not added” and took the picture early. Restored the two confirmed added views from the unchanged base branch’s audit and inspected both. The other captures stay as taken. Set the unfinished article and its screenshots aside to follow the owner’s new order. The IRS should now start the visit and take the person back after verification. The existing Utah-first milestone remains in history.

## December 13, 2026 · Portraits

Generated a pair of synthetic photos for each fictional adult. Replaced the illustrated heads and the rotated copy that served as a selfie. Kept only small JPEGs and signed Jordan’s actual license JPEG with the rest of the six-field fixture. Changed the document numbers and invented street addresses, including ZIP codes. The [source notes](SOURCES.md#portraits-and-invented-values) record provenance and limits.

Looked at both heights for both people. The ZIP wrapped behind the strip on each short license. The test caught it on the phone copies too. Moved the class to the issuer strip on compact faces so the street, city, state and ZIP all fit. Left the tall cards alone.

After the compact fix, lint, typecheck, export, all 18 browser cases and the four signature tests passed. No browser errors or failed requests.

## December 13, 2026 · From IRS sign-in to the wallet

Moved the starting point to the IRS Individual Online Account. The entry button opens Login.gov. With an unverified account, Jordan can choose Utah’s GET Mobile ID, decline or approve the six-field request, see the result of the local signature check and match a selfie. The sign-in action authorizes sharing the verified name and account link. An identity check now returns to the IRS directly. Open Login.gov wallet to see the verified card land in the pocket. Casey starts at the IRS too, with a passport as the first choice after the handoff. Each of the four alternatives returns to the same signed-in account for that person.

Compared the [reference screens and marks](SOURCES.md#irs-sign-in-and-alerts) with the phone and desktop builds. Used the IRS masthead and its two blues and Source Sans 3, Login.gov’s paired wordmarks and Public Sans, then GET’s lighter blue, curved division and circular license portrait. Kept the full-size license drawing for the wallet. Adapted the agency screens to one sign-in option. No credential entry, government banner, fabricated website address or contact with an identity or tax service. The one concept mark stays fixed. Moved step-by-step simulation notices to the project notes. The desktop not-official statement stays.

A later IRS session starts directly, followed by a Login.gov banner. The prompt can confirm that session or end it immediately. Reporting returns to a signed-out IRS and points to recent activity. The session list can act on an unresolved sign-in even if the banner disappears. Ended sessions cannot be restored by undoing an unrelated share. Kept this visit in memory. No browser storage, server, push subscription or agency session. The response after access is an interaction study with an already authenticated device. A verified identity on its own does not make silent sign-in safe.

### Implementation and inspection

- Used a real web camera request for front video only, a live oval preview and one in-memory frame on approval. On failure or denial the app silently uses the other synthetic portrait. The blink and the match are acted. The web flow fails closed on an invalid signature or unavailable Web Crypto and offers another choice. No camera on the other routes. The timers add up to 9.8 seconds of scripted waiting, plus browser work, permission and user time. The app makes no timing claim.
- Recomputed every digest and verified the new fixture independently using CBOR and cryptography tools. Chromium and WebKit verified exactly the same signed bytes. The test key has no state provenance. Issuer trust, holder binding, liveness and external checks are assumptions.
- Ran real grant and denial paths with Chromium’s test camera. Asserting a granted permission alone missed a headless browser with no usable frames. The test now requires a live track and a nonempty local frame, an ended track and a zero-size canvas afterwards. Checked requests stayed local and read-only. No visitor image went to a server. Tested synthetic video tracks on both engines for late grants, hidden pages, capture and leaving the page. Navigating instantly after hiding the page canceled an in-flight fallback JPEG in WebKit. Waiting for each case to finish made the isolated checks pass without hiding any errors.
- Inspected the vertical layouts at 390 × 664 and 390 × 844, the browser frame at 1440 × 940, and the handoffs in the sign-in clips. Corrected the nested wallet shadow on alternative methods and the labels on the methods, Activity link and notification. Rechecked 26 states at each height with axe, with no reported violations. This is an automated check, not an accessibility certification. Checked both return routes and replayed the QR and tap interactions in WebKit and Chromium. No physical camera, live biometric match, device haptics, push service or agency integration was tested.
- Checked browser Back and Forward after sign-out and canceled halfway through photo comparison. Neither brought back a session or completed a canceled check.
- The first complete run after the IRS change counted two sessions and two deposits when switching from Jordan to Casey in the long demo. Reproduced it by visiting Activity and starting unverified from the round button. The store had one of each. The browser kept the old tabs hidden underneath a second wallet. Changing React keys alone left both sets of IDs in the page. Closing the proof stack before setting verified state fixed the duplicate at its source. Kept the strict record counts and added assertions for one navigation bar and one Activity panel.
- Repeated the handoff in one tab from a populated wallet, alternating Casey, Jordan and Casey. After dismissing a late notification, Activity could still report the unknown session. Casey’s next sign-in reflected the new refund status after a deposit. Reset removed the sign-ins. Also tried the phone flow and both reader methods at 320 × 568, 375 × 667 and 1440 × 940. At the smallest width some buttons require scrolling.
- Retook the first and later sign-in clips and inspected the handoffs. Checked the concept pill in all 406 frames and found no decodable records. Ran a keyboard-only walkthrough from the IRS through the field list, selfie, both sign-in responses and later session termination at both heights. All operations worked. The inset focus ring crowded some letters on small links including Done and End session. Keeping the target-spacing follow-up separate from the functional change.

Lint, typecheck, web export and all 20 browser cases passed on the IRS sign-in build, including the one-tab assertions and both people’s original wallet demo. No console errors, failed requests or incorrect outcomes. Repeated the four signature tests and independent digest and signature checks. The entry bundle starts with `entry-3d84bd8d`.

## December 13, 2026 · Milestone for IRS sign-in

Open **`/prototype/?start=utah`** on a host serving commit `1d485788125b5e6da5442dd12a245038d04f4a38`. The directory alone has the same start. The [owner’s preview address](https://login-wallet-concept.vercel.app/prototype/?start=utah) tracks the build the owner deploys. Check that the first screen says “Sign in to your account”. A preview of the previous milestone starts in the wallet. There was no deployment from this branch during this work. The [commit-specific viewer](https://htmlpreview.github.io/?https://github.com/slavingia/gsa/blob/1d485788125b5e6da5442dd12a245038d04f4a38/prototype/index.html) loads the exported files from GitHub through a third party. Declining camera access uses a synthetic portrait.

1. Continue with Login.gov, choose the Utah mobile driver license, share in GET Mobile ID and take a selfie. The IRS opens to Jordan’s account.
2. Sign out and continue again in the same tab. Open the Login.gov notification. Yes leaves the session alone. No immediately signs the IRS session out and offers Activity. Sign in again to try the other answer.
3. In **Login.gov wallet → Activity** use **End session** then **Open IRS**. The session stays closed. A reload restarts the example. `?start=verified` opens the filled wallet. `?start=casey` starts at the IRS with Casey’s passport first.

The project is a personal design proposal. See [what runs locally, what’s acted, and the reference screens](SOURCES.md#irs-sign-in-and-alerts).

## December 13, 2026 · Check the public link and keyboard focus

Compared the [IRS milestone viewer](https://htmlpreview.github.io/?https://github.com/slavingia/gsa/blob/1d485788125b5e6da5442dd12a245038d04f4a38/prototype/index.html) with the committed HTML and JavaScript. Opened the public link in Chromium at 390 × 664, WebKit at 390 × 844 and desktop Chromium at 1440 × 940. Completed the first sign-in, signed out, reported the new session, checked Activity and tried the checkpoint both ways, reset and opened the preset. Inspected the pictures from those runs. Used the synthetic selfie with the camera disabled. The owner's preview now also serves the IRS milestone bundle.

Allowed more room for the keyboard focus ring on the links in GET, the IRS and Login.gov, the notification and the actions in Activity. Ran the sign-in by keyboard at both heights and looked again at Done, the alert and End session. Added checks that use Tab and Enter or Space and measure the space for the ring around the text. Lint, typecheck, export and all 20 browser cases passed. No console errors or failed requests.

## December 13, 2026 · Passport and travel actions

The [owner’s preview](https://login-wallet-concept.vercel.app/prototype/?start=utah) served the same JavaScript bytes as the IRS milestone at 7:44 pm Eastern. Walked it with motion on in mobile Chromium, mobile WebKit and desktop Chromium. First and returning sign-ins, a reported session, the Activity entry, QR, tap and the preset all worked without a browser or request error. Camera disabled.

Inspected the 131 earlier views and 110 additions at each phone height. The first pass found no missing concept label, scannable code or overflow inside text boxes. Looking at the pictures also caught a line that ran under the pocket on the passport. Casey’s arrival action was entirely below the fold. Both people still had the same abbreviated expiration. Checked the [date and field conventions](SOURCES.md#shape-and-material). Kept the booklet aspect and binding. Gave each passport its own complete date and kept document number and expiration out of the partial page views. Kept the birth date off the citizenship answer.

The first revision put the check-in response under the two actions. It could scroll out of sight, and part of an expiration reminder was visible. The new result replaces the check-in action in place. Removed the old reminder promise because there is no scheduled renewal notice. Coming home stays beside check-in. On Jordan’s passport its label changes after sending the declaration. Added tests for field visibility, both check-in outcomes and the return from arrival. Tried both people in Chromium and WebKit at 320 × 568, 375 × 667, 390 × 664 and 390 × 844. The smallest phone needs a scroll. The requested phone sizes show both actions together.

Lint, typecheck, export and all 20 browser cases passed, with no console errors or failed requests. Also ran the README instructions in order from a blank tab in Chromium at 390 × 664 and WebKit at 390 × 844. Both made it through the IRS account, both answers to the notification, later termination in Activity, proof of age, QR, tap and the declaration. The camera was disabled for these walkthroughs.

## December 13, 2026 · Review by frame, by keyboard and by pixel

Inspected the handoffs one frame at a time. In the old transition, the new app started at zero opacity. Sometimes that left a solid blue frame. Kept each incoming screen visible as it comes forward. The question opens from the notification. The concept label stays in place. Reduced motion skips the handoff.

An axe-core run on the stable views called out the IRS Sign out target behind the banner on short phones. The two covered header buttons now wait for the banner to disappear. A person can dismiss the banner, keep it open by focusing a control or let it expire and review the same sign-in from Activity. The test checks each choice and verifies that reporting a session after the banner expires still closes the IRS session.

Sampled the background behind text with the type hidden, including strips and pulled cards separately. The fine curves converged behind the North Carolina license’s age answer. Lightened the dense parts of the patterns on the license, passport and veteran ID. Increased contrast on Verified person and moved the dogwood away from the name. The smallest phone could wrap Common Access Card in the pocket. Adjusted the narrow label. The fade at the end of the scroll area could darken the last visible line in Activity and on very short phones. Kept a much lighter edge. Rechecked 320 × 568 as well as both requested sizes.

Captured and inspected four clips for the PR. All 605 frames have the mark. Checked for blank frames. ZXing decoded no records in the GIFs. The new card clip shows the lift, movement in the pocket and release. The lighting stays fixed. The check of the Social Security paper turned up a separate low-contrast crossing behind its small type. That needs another pass.

Lint, typecheck, export and all 20 web cases passed. No console errors or failed requests. Replayed all 482 phone views, checking card text boxes at every capture. Axe-core reported no violations on the 384 stable screens scanned. This automated check does not establish conformance. The moving or timed states had a visual check. No change in the settled card, code or pocket pixels between later frames at either height with motion on. The lift and sound cues still fired. Native haptics were not tested.

## December 13, 2026 · Paper and the return to the passport

Lightened the fine lines on the Social Security card and darkened the printed legend. Rechecked the text over the still background on all four children’s cards at both phone heights. The low-contrast crossing is gone. Retook the eight pictures and inspected the border, lettering and blank signature line.

Casey’s passport still said Coming home after the declaration was sent. It now says At the airport. Both passports reopen their own arrival instructions without sending another declaration. Added the return and repeat check to the browser test. Used the natural scroll position after Done for the new pictures. Replayed the trip in Chromium and WebKit at both phone heights, and in WebKit on the smaller sizes down to 320 × 568.

Lint, typecheck, web export and all 20 browser cases passed. No console errors or failed requests. All four signature tests passed. Independently checked each CBOR digest and the ES256 signature with a second implementation. The web bundle starts with `entry-ac7907e6`.

## December 13, 2026 · Test the walkthrough as written

Rewrote the five-minute walkthrough from the first IRS visit, with alternate starts, a second visit, both responses to the alert, a later sign-out from Activity, a proof of age, both checkpoint methods and a declaration. Replayed those exact actions in the new export with motion on, from a blank tab in Chromium at 390 × 664 and WebKit at 390 × 844. Both finished in Share. Reviewed the resulting account, report, wallet, reader and arrival screens. Used the synthetic selfie.

Added the IRS instructions for ITIN holders to the [sources](SOURCES.md), alongside references for the older examples involving physical military IDs, FedNow, Trump Accounts and parks passes. Kept the no-SSN proposal separate from current sign-in options. The program count describes places people live. We could not verify enrollment, phone compatibility or support for the exact online presentation by each issuer.

## December 13, 2026 · Write-up, sharing image and public build

Moved the story to the IRS and added the return alert, alternate paths, a TSA reader and a Mobile Passport Control example. Put the six elements and the retention choices in an expandable section. Kept the difference between the existing Utah credential and State-Endorsed Digital Identity above the first handoff. TSA’s own page gives the end date for Utah’s GET app. Described what the prototype checks and what it assumes, including the gap between a signature and IAL2 and the risk of an alert that comes after access. Updated the material examples and the open questions.

Rebuilt the 58 phone images from the export at twice the display size. Updated the social preview with the whole concept label and the not-official statement. Reviewed the 22 sections on desktop and phone, the disclosure, captions, address changes, both payment states, the label and the source links. Kept the existing scrollable rows on narrow screens. Their edges show that another picture follows. Each image file is a complete marked screen. The first keyboard check of the disclosure found that the focus ring touched the first line after it. Added space and shortened the question.

The [final exported build](https://htmlpreview.github.io/?https://github.com/slavingia/gsa/blob/692c430c2fae25800a971c156d58e8cea64b90da/prototype/index.html) opens the IRS via a third-party viewer. Compared both the index and JavaScript with commit `692c430c2fae25800a971c156d58e8cea64b90da`. Tested the actual URL in Chromium at 390 × 664 and 1440 × 940 and WebKit at 390 × 844. Completed first sign-in, reported a later sign-in, checked Activity, tried both TSA methods, restarted and opened the verified preset. Camera disabled for these visits. No page or request errors. Reviewed all three sets of pictures. The owner’s separate deployment and GitHub Pages stay untouched.

In Chromium and WebKit at 320, 390, 760, 900, 901, 1280 and 1440 px, decoded all 59 image placements, checked alt text and tab order for all 19 galleries, and used the keyboard to open and close the field list and scroll the rows. The page fits without horizontal overflow. Followed all three local entry links in both browsers at 390 and 1440 px. No browser or request errors. Axe-core reported no issues in the open and closed views at 320, 390 or 1440 px.

## December 13, 2026 · Paired screens

Captured 241 phone views at each of 390 × 844 and 390 × 664 in [after](after/). Matched all 131 from [before](before/) and two more of Casey’s full license and reader views in the original audit. That leaves 108 new states of the two journeys, including errors, expiry, disclosure choices, confirmation, sign-out and the return to the passport. Retook the affected screens after the last changes to motion, the passport and the paper card. Rechecked the phone label against both backgrounds on every frame. No extra simulation notices in the new phone text. ZXing decoded no records in the 482 new phone views or 58 article images.

Captured both desktop starts, the page by section at 390 and 1440 px and the expanded list of data elements. Reviewed the pictures at both sizes. Some filenames in the earlier audit described a different moment. For example, its waiting picture shows a refund, and its long code shows a CAC. Matched by what was actually displayed. Left the earlier files as they were. The older screens show the old disclaimers.

## December 13, 2026 · Review clips and sheets

Used full phones for each comparison. Kept the source frames at both heights. To fit the PR, combined adjacent actions vertically where several new views belong together or the older audit had no base image. Inspected every sequence. The 71 sheets comprise 216 complete phones. Compared each one to its source, checked the label again and found no decodable records. The four clips cover the first sign-in, both replies to the alert, QR and tap at the checkpoint, and moving and opening cards with the light sweep gone. All 605 frames keep the concept label.

Checked the [owner’s preview](https://login-wallet-concept.vercel.app/prototype/?start=utah) again at 8:27 pm Eastern. The JavaScript still matches the IRS milestone, before the keyboard, notification and travel follow-ups. Verified the default, [Casey](https://login-wallet-concept.vercel.app/prototype/?start=casey) and [already verified](https://login-wallet-concept.vercel.app/prototype/?start=verified) entry points there too. The [pinned link](https://htmlpreview.github.io/?https://github.com/slavingia/gsa/blob/692c430c2fae25800a971c156d58e8cea64b90da/prototype/index.html) has the final app changes. These links are for feedback on a personal concept. No deployment requested.

## December 13, 2026 · Index the review

The [tall phone](../5/844.md) and [short phone](../5/664.md) comparisons show each view separately. Matched 72 original views directly to files in `a598e98`. Pinned the other 61 to `aff6142`, the before-only capture of that same export. The PR groups some of these in paired sheets stored with the clips. The after pictures and sheets are pinned to `0b655ef`. Checked each original and after path, Git object, image width, table column and person against the inventory. All 133 comparisons and 108 new views appear at each height.
