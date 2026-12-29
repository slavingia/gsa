# Prove an income limit

A design concept by Sahil Lavingia. No agency has approved it. The Marshall White Center's scholarship is a real Ogden City program, which has not seen this or agreed to it. All personal records are invented.

A parent asks for a scholarship for a youth program. They can review a single question, keep the answer in their wallet and decide separately whether to show the center. Staff only see the program, the year and limit, the answer, single or joint status and the dates. A joint answer covers both spouses. The center decides. The [sources and assumptions](../.github/pr/verify/SOURCES.md#a-scholarship-at-a-city-recreation-center) explain what the program also needs. The rule is that income “must not exceed” $46,771 for a family of four, and the question answered is “under”, so `limit` is 46772 and the words on screen are “$46,771 or less”.

## Try the wallet

From this repository’s root, serve the committed web export.

```sh
python3 expo/scripts/serve_wallet.py
```

Open [the request](http://127.0.0.1:4173/?start=income) in a top-level tab or hold the opening screen and choose **Income proof for a scholarship**. You can also open **Add a credential or relationship** in a verified wallet, then **Proof of income**. On a crowded short screen, use **+**.

The round trip requires a separate local test issuer implementing the contract below. No issuer ships in this repository. Other hosts and a missing issuer take you to the in-person alternative. Run the browser check below for an isolated walkthrough with an independent test double.

1. Review the year, limit and program. Open the IRS app or choose another way.
2. Review the answer before sharing. Approval returns a signed yes or no. Declining returns no income information.
3. The wallet checks the signature and the request, then adds a card and an Activity entry. A new valid proof replaces the old one in place. Declining keeps the earlier proof.
4. Close the card. Reopen it from the pocket and choose **Show to the center**. The wallet verifies it again. **See what they see** previews the reader. Activity records the showing. The illustrated code cannot scan. No service at the center receives anything.

The card lasts for this wallet visit, at most 30 days. Resetting or changing people starts over. The local server sends a refresh of an inner screen back to a new request. It never restores a previous answer. A single handoff uses this tab’s `sessionStorage` for a pending request, the public key and the existing sample wallet. The wallet removes the entry when it loads again. Closing the tab clears the session. The card stays out of other phone wallets and agency lookups.

## Version 1 on loopback

Use the exact numeric addresses below. The browser must support Web Crypto, session storage and origin referrers. Each app replaces the current page. Both payloads use the fragment, which stays out of HTTP requests and referrer headers. The receiving page removes it before routing. A fragment is visible to the browser and scripts on the page. Use invented data only.

| Part | Contract |
| --- | --- |
| America, on its own | `http://127.0.0.1:4173` |
| Issuer | `http://127.0.0.1:4174` |
| Availability and trust | Read `/.well-known/income-demo.json` on the fixed issuer origin with no credentials or redirects. Pin the public P-256 JWK (`kty`, `crv`, `x`, `y` only) for this request. |
| Encoding | Compact UTF-8 JSON. Use unpadded base64url. Timestamps are integer Unix seconds. Dollar limits are integers. Reject duplicates, extra fields and noncanonical encodings. |
| Request | Navigate to the issuer’s `/#request=<encoded JSON>`. Require a matching wallet referrer origin, exact callback and this complete program tuple. |
| Success | Return to the fixed callback with `#proof=<compact JWS>`. Require an outstanding request in this tab, the issuer referrer origin and the wallet audience. |
| No proof | `#declined=<nonce>`, `#back=<nonce>` or `#unavailable=<nonce>`. These unsigned navigation outcomes cannot add a card. Missing and processing records return the same unavailable outcome. |

The following values illustrate the schema. Replace placeholders and example times before encoding. A nonce is 32 fresh random bytes encoded as base64url. One request lasts less than 300 seconds.

```json
{"v":1,"requester":"Login.gov app concept","purpose":"Marshall White Center scholarship","limit":46772,"year":2025,"nonce":"<nonce>","origin":"http://127.0.0.1:4173","returnTo":"http://127.0.0.1:4173/?start=income","iat":1800000000}
```

Use exactly this protected header in this order. The second object is the claim set. Sign the ASCII string `base64url(header).base64url(claims)` with ES256 and append a dot and the encoded 64-byte P-256 signature (`r || s`).

```json
{"alg":"ES256","typ":"income-proof+jwt","kid":"irs-income-demo-v1"}
```

```json
{"iss":"http://127.0.0.1:4174","aud":"http://127.0.0.1:4173","nonce":"<nonce>","purpose":"Marshall White Center scholarship","limit":46772,"year":2025,"agi_under":true,"filing_status":"single","iat":1800000001,"exp":1802592001}
```

`agi_under` is a boolean. At $46,771 the answer is true, and at $46,772 it is false. Status is `single` or `joint`. The answer contains no AGI, person identifier or transcript. Reject any other program, threshold or year. The closed list has one entry so a caller cannot vary the limit to infer an amount. Adding overlapping programs would need a separate privacy review.

Verify the signature over the original bytes before trusting claims. Require the exact issuer, audience, nonce and program. Issuance must fall within the request window and cannot be in the future. The proof expires exactly 2,592,000 seconds later. A showing lasts at most a minute and cannot extend the proof. The public key comes only from the local test origin. Control of that origin would allow forgery. This demonstrates signature verification without establishing government identity or binding the proof to a person.

## Paired iOS Simulator

America can also answer a sign-in request and collect a proof through iOS app links. All identities and program details are sample data. A separate, paired test app must implement the peer side of the protocol. Only America is included here. The IRS app’s paired demonstration build answers the sign-in request and nothing else.

America’s native build answers on `walletconcept://` beside its own scheme, and links the demonstration keys in `modules/wallet-demo`. It links none of the other modules in that folder. Run `npm ci` in `expo/`. Then, from `expo/america/` on an Apple silicon Mac with Xcode, Node 22, CocoaPods and a booted iPhone simulator, build a standalone Release app.

```sh
npx expo prebuild --platform ios --no-install
pod install --project-directory=ios
xcodebuild -workspace ios/America.xcworkspace -scheme America -configuration Release -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath "$PWD/.expo/demo" ARCHS=arm64 ONLY_ACTIVE_ARCH=YES CODE_SIGN_IDENTITY=- build
xcrun simctl install booted .expo/demo/Build/Products/Release-iphonesimulator/America.app
```

A wallet built before America (`com.sahillavingia.walletconcept`) claims the same scheme. Keep only one of the two on a simulator.

With `EXPO_PUBLIC_IRS_APP=irs://agency/` set for `xcodebuild` as well, the checklist hands off to the IRS app’s sample build on the same simulator in place of the stand-in, and the answer comes back to `america-concept://checklist` (see [the checklist and the agency apps](VERIFY.md#the-checklist-and-the-agency-apps)).

Use a fresh demo P-256 key pair for each participant. Provision America while it is stopped. Its simulator data container is `xcrun simctl get_app_container booted com.sahillavingia.americaconcept data`. Write `Library/Application Support/wallet-simulator-demo.pair` with permissions `0600`. The 97 bytes are the wallet’s own 32-byte private scalar followed by the peer’s 65-byte uncompressed public point (`04 || x || y` in hex). The issuer private key never enters the wallet. Exchange only public points. Replace both pairs to start over and discard the files after testing. CryptoKit reads these keys in the simulator, and on a phone only in a build made with the opt-in below. No signing key ships here.

1. Enroll Face ID in Simulator’s **Features** menu. Open a sign-in request from the paired test app. Allow Face ID and choose **Matching Face** during the iOS prompt. This exercises the system prompt with a simulated match. Only Jordan’s verified sample wallet can confirm. A fresh sign-in request opens **Already verified** for Jordan. If you chose a different person, cancel, change the person from Account and start again.
2. Review the verified name and account identifier. **Confirm and return to IRS** sends just those two sample fields with the signed reply. **Cancel** sends no identity.
3. Return to the wallet with the iOS return control or open it from the Home Screen. Choose **Add a credential or relationship**, **Proof of income**, then **Open IRS app**. A verified answer appears in the same pocket and Activity as the web example. The card stays in memory on the device. Restarting the app clears it.

You can also hold the splash on launch or use **Choose a person** in Account to start **Income proof for a scholarship**. This starts a fresh wallet. Without a paired issuer the simulator offers the local browser flow when the wallet server is running. The proof stays in that browser visit. If neither app is available, the request explains the in-person option. The browser acts the face check. On iOS a local sign-in uses the same system check as an incoming request, and cancelling it leaves the sample session signed out.

### On a phone

A phone build leaves the demo keys out unless it is asked for them. In `expo/america/`, set `WALLET_DEMO_DEVICE=1` for both `pod install` and `xcodebuild`, and sign with a development profile so a computer can copy a file into the app.

```sh
WALLET_DEMO_DEVICE=1 pod install --project-directory=ios
WALLET_DEMO_DEVICE=1 xcodebuild -workspace ios/America.xcworkspace -scheme America -configuration Release -destination 'id=<device id>' -allowProvisioningUpdates DEVELOPMENT_TEAM=<team> build
xcrun devicectl device install app --device <device id> <path to America.app>
```

The key file is the same 97 bytes at the same path. Copy it in with `xcrun devicectl device copy to --domain-type appDataContainer --domain-identifier com.sahillavingia.americaconcept`. The paired test app's own script does this for both apps. The steps and messages are the ones above, with the phone's real Face ID in place of the simulated match. Anyone who can sign a development build for the phone can replace these keys. Do not ship a build made this way.

### Simulator messages

Each URL carries one compact JWS in its fragment. Use the same JSON, base64url, P-256 and Unix time conventions as the web version. Use the exact protected header `{"alg":"ES256","typ":"<type>+jwt","kid":"<sender>-simulator-demo-v1"}` with sender `wallet` or `irs`. Each request uses a fresh 32-byte nonce and expires after five minutes. Consume a pending challenge once. All replies include `iss`, `aud`, `nonce` and `iat`. Use the exact sender and receiver schemes including `://`.

| Link | Type | Required data |
| --- | --- | --- |
| `walletconcept://sign-in#request=` | `sign-in-request` | `v=1`, `requester="IRS app"`, `origin="irs://"`, `aud="walletconcept://"`, `returnTo="irs://sign-in"`, `nonce`, `iat` |
| `irs://sign-in#reply=` | `sign-in-reply` | `status="approved"` with `name="Jordan Rivera"` and `accountId="80524917"`, or just `status="cancelled"` in addition to the four reply fields |
| `irs://income#request=` | `income-request` | Web request with `origin="walletconcept://"`, `aud="irs://"` and `returnTo="walletconcept://income"` |
| `walletconcept://income#proof=` | `income-proof` | Web claims with `iss="irs://"` and `aud="walletconcept://"` |
| `walletconcept://income#reply=` | `income-reply` | `status` is `declined`, `back` or `unavailable`. No answer or reason. |

## Boundaries

Another app can claim a [custom scheme](https://developer.apple.com/documentation/xcode/defining-a-custom-url-scheme-for-your-app) and intercept a link. Pairing checks who signed a message. It cannot make URLs confidential, authenticate the operating system’s choice of app or bind a proof to a person. A production design would use verified [universal links](https://developer.apple.com/documentation/xcode/allowing-apps-and-websites-to-link-to-your-content) or app attestation, protect the messages in transit and address issuer trust, holder binding, consent records, accessible alternatives, correction, expiration and revocation. The separate request and showing are design choices. They do not establish legal authority.

## Check it independently

In `expo/`, after `npm ci`, run the following. The wallet app never holds a private issuer key. Tests create disposable pairs for synthetic responses.

```sh
npm test
node --test scripts/*.test.mjs
npm run lint
npm run typecheck
npm run export:web
uv run -q --with playwright --with pillow python scripts/check_web.py --case income
```

Omit `--case income` to run the entire wallet check.
