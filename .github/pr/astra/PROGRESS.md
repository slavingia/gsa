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
