# Prove an income limit

A design concept by Sahil Lavingia. No agency has approved it. Juniper Pool, the program and all personal records are invented.

A parent asks for a swim lesson fee waiver. They can review a single question, keep the answer in their wallet and decide separately whether to show the pool. Staff only see the program, the year and limit, the answer, single or joint status and the dates. A joint answer covers both spouses. The pool decides whether to waive the fee. The [sources and assumptions](../.github/pr/verify/SOURCES.md#a-swim-lesson-fee-waiver) explain where a real program needs more.

## Try the wallet

From this repository’s root, serve the committed web export.

```sh
python3 expo/scripts/serve_wallet.py
```

Open [the request](http://127.0.0.1:4173/?start=income) in a top-level tab. You can also open **Add a credential or relationship** in a verified wallet, then **Proof of income**. On a crowded short screen, use **+**.

The round trip requires a separate local test issuer implementing the contract below. No issuer ships in this repository. Other hosts and a missing issuer take you to the in-person alternative. Run the browser check below for an isolated walkthrough with an independent test double.

1. Review the year, limit and program. Open the IRS app or choose another way.
2. Review the answer before sharing. Approval returns a signed yes or no. Declining returns no income information.
3. The wallet checks the signature and the request, then adds a card and an Activity entry. A new valid proof replaces the old one in place. Declining keeps the earlier proof.
4. Close the card. Reopen it from the pocket and choose **Show to Juniper Pool**. The wallet verifies it again. **See what they see** previews the reader. Activity records the showing. The illustrated code cannot scan. No pool service receives anything.

The card lasts for this wallet visit, at most 30 days. Resetting or changing people starts over. The local server sends a refresh of an inner screen back to a new request. It never restores a previous answer. A single handoff uses this tab’s `sessionStorage` for a pending request, the public key and the existing sample wallet. The wallet removes the entry when it loads again. Closing the tab clears the session. The card stays out of other phone wallets and agency lookups.

## Version 1 on loopback

Use the exact numeric addresses below. The browser must support Web Crypto, session storage and origin referrers. Each app replaces the current page. Both payloads use the fragment, which stays out of HTTP requests and referrer headers. The receiving page removes it before routing. A fragment is visible to the browser and scripts on the page. Use invented data only.

| Part | Contract |
| --- | --- |
| Wallet | `http://127.0.0.1:4173` |
| Issuer | `http://127.0.0.1:4174` |
| Availability and trust | Read `/.well-known/income-demo.json` on the fixed issuer origin with no credentials or redirects. Pin the public P-256 JWK (`kty`, `crv`, `x`, `y` only) for this request. |
| Encoding | Compact UTF-8 JSON. Use unpadded base64url. Timestamps are integer Unix seconds. Dollar limits are integers. Reject duplicates, extra fields and noncanonical encodings. |
| Request | Navigate to the issuer’s `/#request=<encoded JSON>`. Require a matching wallet referrer origin, exact callback and this complete program tuple. |
| Success | Return to the fixed callback with `#proof=<compact JWS>`. Require an outstanding request in this tab, the issuer referrer origin and the wallet audience. |
| No proof | `#declined=<nonce>`, `#back=<nonce>` or `#unavailable=<nonce>`. These unsigned navigation outcomes cannot add a card. Missing and processing records return the same unavailable outcome. |

The following values illustrate the schema. Replace placeholders and example times before encoding. A nonce is 32 fresh random bytes encoded as base64url. One request lasts less than 300 seconds.

```json
{"v":1,"requester":"Login.gov app concept","purpose":"Juniper Pool fee waiver","limit":55000,"year":2025,"nonce":"<nonce>","origin":"http://127.0.0.1:4173","returnTo":"http://127.0.0.1:4173/?start=income","iat":1800000000}
```

Use exactly this protected header in this order. The second object is the claim set. Sign the ASCII string `base64url(header).base64url(claims)` with ES256 and append a dot and the encoded 64-byte P-256 signature (`r || s`).

```json
{"alg":"ES256","typ":"income-proof+jwt","kid":"irs-income-demo-v1"}
```

```json
{"iss":"http://127.0.0.1:4174","aud":"http://127.0.0.1:4173","nonce":"<nonce>","purpose":"Juniper Pool fee waiver","limit":55000,"year":2025,"agi_under":true,"filing_status":"single","iat":1800000001,"exp":1802592001}
```

`agi_under` is a boolean. At exactly $55,000 the answer is false. Status is `single` or `joint`. The answer contains no AGI, person identifier or transcript. Reject any other program, threshold or year. The closed list has one entry so a caller cannot vary the limit to infer an amount. Adding overlapping programs would need a separate privacy review.

Verify the signature over the original bytes before trusting claims. Require the exact issuer, audience, nonce and program. Issuance must fall within the request window and cannot be in the future. The proof expires exactly 2,592,000 seconds later. A showing lasts at most a minute and cannot extend the proof. The public key comes only from the local test origin. Control of that origin would allow forgery. This demonstrates signature verification without establishing government identity or binding the proof to a person.

## Boundaries

A future native transport could carry the same fragments on `irs://income` and `walletconcept://income`. Register the callback and authenticated app identities separately. Custom schemes alone do not authenticate either app. This web implementation refuses those callbacks. A real system would need issuer trust, holder binding, consent records, accessible alternatives, correction, expiration and revocation rules. The separate request and showing are design choices. They do not establish legal authority.

## Check it independently

In `expo/`, after `npm ci`, run the following. The wallet app never holds a private issuer key. Tests create disposable pairs for synthetic responses.

```sh
node --test scripts/mdl.test.mjs scripts/income.test.mjs
npm run lint
npm run typecheck
npm run export:web
uv run -q --with playwright --with pillow python scripts/check_web.py --case income
```

Omit `--case income` to run the entire wallet check.
