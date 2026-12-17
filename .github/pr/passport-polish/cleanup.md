# Passport cleanup

[Task 2](screens-844.png) · [After cleanup](screens-after-cleanup-844.png)

## What changed

The baseline is `0e5ebe6`. The scan stays in one component. Reader faults, HTTP retries and booklet geometry already have independent tests. The screen still gets a fresh nonce for each read, sends the evidence once, clears the chip buffers and routes to the same destinations.

### Searches against the baseline

I ran these searches from the repository root. The table refers to each command by its line number, starting at 1. I also checked for imports outside Login and reviewed the indexed catalogue reads. The native modules had no calls to the removed names. The later client still uses the device store, including its saved keys.

```sh
git grep -nE '^(import|export).*(Words|Next|SERVER|Finished|VERSION|Options|FaceCheck|Emulated|Taken|trialCode|Kept|REPORT|FAULTS)' 0e5ebe6 -- expo/src/login expo/modules expo/plugins idp-mock
git grep -nE 'passport\.harness|passport\[|done\.harness|an emulated test chip' 0e5ebe6 -- expo/src/login expo/modules expo/plugins idp-mock
git grep -nE '<Seals|<Wordmark|<Printed|type (CameraHandle|Held|Reader) =' 0e5ebe6 -- expo/src/login expo/modules expo/plugins idp-mock
git grep -nE 'emulate\(|PACE|FAULTS|faults: Record|classify\(error\)' 0e5ebe6 -- expo/src/login expo/modules expo/plugins idp-mock
git grep -nE 'tries:|options\.tries|request \? \{\} : \{\}|pending\?|minimum_version|\.pending' 0e5ebe6 -- expo/src/login expo/modules expo/plugins idp-mock
git grep -nE 'passport-read-result.json|/api/verify/passport_chip|document-capture-session|300_000|expires_in: 300' 0e5ebe6 -- expo/src/login expo/modules expo/plugins idp-mock
git grep -nE 'Verify another way online\.|Verify on the website\.|Get a new link online\.|Start over on the website\.|cannot check this passport' 0e5ebe6 -- expo/src/login expo/modules expo/plugins idp-mock
git grep -nE 'available\(\)\.then|saveReport\(|record\.lines =|state !== .active.|attempts: 0|lines: \{ source:' 0e5ebe6 -- expo/src/login expo/modules expo/plugins idp-mock
git grep -nE 'short \? 170 : 220|<Booklet|<Stamp|176 250|Math.round\(progress|\./flip|edge\(' 0e5ebe6 -- expo/src/login expo/modules expo/plugins idp-mock
git grep -nE 'sod: .., data_groups: \{\}|const [ab] = .(AAAA|BBBB)' 0e5ebe6 -- expo/src/login expo/modules expo/plugins idp-mock
git grep -nE 'EXPO_PUBLIC_LOGIN_|LOGIN_TRIAL|LOGIN_ALLOW_LOCAL|MOCK_CHIP_|MOCK_APP_|mrzCamera|boundActiveAuthentication' 0e5ebe6 -- expo/src/login expo/modules expo/plugins idp-mock
```

| Search | Removal or merge | Evidence |
| --- | --- | --- |
| 1 | Made `Words`, `Next`, `Finished`, `SERVER`, `Taken`, `VERSION`, `Options`, `FaceCheck`, `Emulated`, `trialCode` and the attestation adapter’s `Kept` private | Their only uses are in their defining files. Imports of `Kept` come from the separate device store. The older client’s `Words` is a separate component. |
| 2 | Removed `passport.harness` | The emulated-chip sentence had no reader. Both the welcome and screen footer use `done.harness`. The longer refusal strings are still read through `REFUSED` in `handoff.ts`. |
| 3 | Removed the `Seals` size prop and the unused width and height defaults for `Wordmark` and `Printed` | Neither seal row passes a size. Both wordmarks pass width and both printed images pass height. Their dimensions are unchanged. |
| 3 | Reused `CameraHandle` for the native view ref and imported the reader state type into the browser as a type only | `Held` had the identical capture signature. Both reader files declared the same three states. The browser still uses its own reader implementation. |
| 4 | Removed the optional progress argument to `emulate` and the undefined fraction from the browser timing table | No call supplies a third argument. All eight staged fractions are numeric. The browser still reports each stage before emulation. |
| 1, 4 | Made `FAULTS` private, dropped the test cast, collapsed the identity map of faults and reused the wrong-key error | Its only import was a type cast. Each of the six keys equalled its expected value. The extra read repeated the same wrong key to check its error class. Both assertions remain. |
| 5 | Removed the redirect fixture’s empty conditional spread and the `tries` override, including the extra wait-index clamp | Both spread branches were empty. Only two redirect fixtures set the override. Redirects stop before retry, and the two waits already define the three attempts. The last attempt returns or throws before indexing the waits. |
| 5 | Removed two unread type members, `Answer.pending` and the top-level `Gate.minimum_version` | Only the nested `app.minimum_version` is compared. HTTP 426 itself triggers the update check. The page renderer’s unrelated pending field stays. |
| 6 | Shared the trial report filename through diagnostics and the chip route through handoff | Both stores used the same filename. The trial and live chip routes matched, and the two follow-up URLs repeated the same prefix. |
| 6 | Named the mock’s capture parameter and nonce lifetime once each | The mock wrote and parsed the same query name. The lifetime appeared once as 300,000 milliseconds and four times as 300 seconds. The independent app and mock agree on the query name. The trial response also advertises 300 seconds. |
| 7 | Shared five repeated English instructions in `words.ts` | The same online verification, website verification, fresh link, restart and unsupported chip sentences occurred under multiple keys. The keys and displayed words stay intact. |
| 8 | Reused the reader refresh and `covers` predicate, typed the scan record from `Report`, combined the typed and emulated source assignment, and shared trial reporting | Mount and resume repeated the same availability check. The screen repeated the cover condition and report field types. Both source branches cleared timing. The two identical report writes still run before the buffers are cleared. |
| 9 | Moved static booklet sizing to `Booklet`, shared stamp placement, used the same view box dimensions and rounded the visible and spoken percentage with one helper | Both screens chose 170 or 220 points, with 80 subtracted for typing. Both stamps used identical offsets and artwork. The paper repeated 176 × 250. Both percentages used the same rounding. |
| 9 | Folded `flip.ts` into `flip.test.ts` | Only that test imported the wrapper. It now imports the production geometry directly and keeps the independent edge calculation local. All three tests remain. |
| 10 | Shared the empty evidence and two illustrative pin values in the tests | Three identical submissions and two identical pairs of pins appeared in `passport.test.ts`. |
| 11 | Kept the build switches and local fault controls | The camera, challenge, trial, local-server, mock and plugin settings all have active consumers. No production flag changed. |

## Checks

Node 22.23.4. Lint, typecheck and the local Login export passed. The bundle check reported `3 files, 4.21 MB of text, none of 16 strings that must not be there`.

| npm test | Tests | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: | ---: |
| Before | 428 + 34 = 462 | 427 + 34 = 461 | 0 | 1 |
| After | 429 + 34 = 463 | 428 + 34 = 462 | 0 | 1 |

No tests were removed. The added test, “gateway errors exhaust the two waits for a question and never repeat a submission”, checks 502, 503 and 504 separately. The existing VICAL test skipped because no list was loaded. The mock’s separate `node --test` run passed all 26 tests.

## Browser walk

The 390 × 844 run used Chromium with default text, the local Login export on port 8397, the website mock on 4383 and the repository’s invented chip. The walk reused the server and sign-in setup from `faults.py` and followed [Task 2’s state list](fixed.md). The original script predates those labels and covers fewer cases.

- **01–07** held the first handoff request, checked the masked account and wallet option, waited for the 20-second camera hint, released the sample frames and hid and restored the page to check the privacy cover.
- **08–18** paused the nonce request, the chip stages and the send for stills. The accepted read reached the stamped booklet and the waiting website confirmed receipt.
- **19–30** checked keyboard focus, sample field values, preservation of the wrong-key warning until the next edit, cancellation, all reader faults and the third failure. Back to passport reset the count. A separate once-only fault succeeded on retry.
- **31–52** covered a lost connection before and during the send, both version actions, the switch, claimed and used links, other HTTP failures and a redirect. The mock handled the second client. Browser interception supplied the network and status failures. The dropped GET made three attempts and the dropped POST made one.
- **53–73** ran each refusal through the mock, including an unknown reason. The harness shortened the wait between chip stages on fault runs. It checked the displayed headings, alerts, actions and button bounds. Expected HTTP refusals and deliberate network drops were excluded from console errors.

All 73 screen rectangles were captured afresh. The sheet reuses Task 2’s captions, layout and indexed PNG palette for comparison.

I opened the sheet and compared it with Task 2. The first pass captured the cold welcome in place of the pending handoff and left the expiry field focused. I reran the walk with the initial request held and the filled form unfocused. In the final sheet I saw no changes to text, layout, booklet poses or actions. A decoded RGB comparison of the 73 screen areas found 61 exact matches. The other 12 frames (02, 04–06 and 10–17) differed by 340 pixels in total out of 15,373,800 across all screens.

I repeated the browser checks at 390 × 664 and at 390 × 844 with 1.5× interface text and line heights, leaving the artwork at its drawn size. These two runs checked the layouts without saving extra captures. The short and tall typed booklets measured 96 and 146 points across including their page edges. The fields stayed above the action button. This was browser testing only. Native camera, radio, accessibility services and store launches remain unverified here.

```text
390 × 844
screens: 73
errors: none

390 × 664
screens: 73
errors: none

390 × 844 with 1.5× text
screens: 73
errors: none
```
