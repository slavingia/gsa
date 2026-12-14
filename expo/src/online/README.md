# Asking for a mobile ID online

A website asks the phone's wallet for a mobile driver's license through the browser's Digital Credentials API,
opens the encrypted answer in the page, and hands the DeviceResponse and the SessionTranscript it built to
`verifyDeviceResponse` (`../mdoc/verify.ts`). Nothing goes to a server: the key that opens the answer is made in the
page for one request and dropped with it.

Where the browser has no Digital Credentials API (desktop browsers, the native build, the simulator), the same flow
runs against the sample wallet (`sampleWallet` in `index.ts`), which reads the request as a wallet would, has
`sampleHolder` answer, and seals the answer to the page's key with the same HPKE or JWE code, so decrypting and
building the transcript run the same either way.

| File | What it does |
| --- | --- |
| `uses.ts` | The three uses (over 21; name and birth date; name and address) as `ItemsRequest`s |
| `annexc.ts` | ISO 18013-7 Annex C, protocol `org-iso-mdoc`: request, SessionTranscript, opening the answer |
| `openid4vp.ts` | OpenID4VP 1.0 over the DC API, protocol `openid4vp-v1-unsigned`, DCQL, `dc_api.jwt` |
| `hpke.ts` | RFC 9180 base mode, DHKEM(P-256, HKDF-SHA256), HKDF-SHA256, AES-128-GCM |
| `jwe.ts` | JWE compact, ECDH-ES direct key agreement, A128GCM or A256GCM |
| `dcapi.web.ts`, `dcapi.ts` | Feature detection and `navigator.credentials.get` in a browser; nothing in a native build |
| `index.ts` | `askOnline`: the whole flow, real or sample |

## What the sources say (checked 2026-12-14)

### The browser call

W3C Digital Credentials (https://w3c-fedid.github.io/digital-credentials/):

```js
const credential = await navigator.credentials.get({
  mediation: 'required',
  digital: { requests: [{ protocol: 'org-iso-mdoc', data: { deviceRequest, encryptionInfo } }] },
});
// credential is a DigitalCredential: { protocol, data }
```

It must run from a user gesture. Several requests can be offered at once; the browser and the person choose one, and
`credential.protocol` says which. `DigitalCredential.userAgentAllowsProtocol(p)` exists in Chrome; Safari 26 has
`DigitalCredential` but only `org-iso-mdoc`. `dcapi.web.ts` feature-detects on that.

### Apple: `org-iso-mdoc` (ISO/IEC 18013-7 Annex C)

Sources: WebKit blog, "Online Identity Verification with the Digital Credentials API", 3 October 2025
(https://webkit.org/blog/17431/online-identity-verification-with-the-digital-credentials-api/); Apple Developer,
"Requesting a mobile document on the web"
(https://developer.apple.com/documentation/identitydocumentservices/requesting-a-mobile-document-on-the-web);
WWDC25 "Verify identity documents on the web" (https://developer.apple.com/videos/play/wwdc2025/232/).

- `data` is `{ deviceRequest, encryptionInfo }`, both base64url CBOR.
- `deviceRequest` is an ISO 18013-5 DeviceRequest (8.3.2.1.2.1). Apple's sample uses version `1.1` with
  `readerAuthAll` and `deviceRequestInfo`; we send version `1.0` with one unsigned `itemsRequest`.
- `encryptionInfo` is `["dcapi", { nonce: bstr, recipientPublicKey: COSE_Key }]`. Our encoder writes the same
  bytes as Apple's sample around the nonce and key (tested in `request.test.ts`).
- The answer's `data` is `{ response }`, base64url CBOR of `["dcapi", { enc, cipherText }]`, opened with HPKE
  (RFC 9180) base mode, DHKEM(P-256, HKDF-SHA256), HKDF-SHA256, AES-128-GCM, `info` = the CBOR SessionTranscript,
  empty `aad`.
- SessionTranscript = `[null, null, ["dcapi", sha256(cbor([Base64EncryptionInfo, origin]))]]`, where
  Base64EncryptionInfo is the exact string sent and origin is the page's serialized origin.
- ISO/IEC 18013-7 itself is paywalled and was not read. The Annex C structures above come from Apple's sample request
  (which decodes to exactly this EncryptionInfo) and from how open implementations build them; the HPKE suite and
  `info` are as Apple's docs and those implementations describe. Not yet checked against a real Apple Wallet answer.

**Registration: required for Apple Wallet.** Apple's page says Apple Wallet requires the request be authenticated
with `ReaderAuth` (ISO 18013-5, 9.1.4), signed over the Annex C SessionTranscript, with the certificate in the
`x5chain` header (RFC 9360), and that the certificate comes from **Apple Business Connect**. The WebKit post says
the same: "Register with Apple Business Connect to receive certificates for requesting IDs from Apple Wallet."
Other wallet apps on iOS may have their own onboarding. This prototype has no such certificate, and the signing key
could not live in a static page anyway, so **Apple Wallet will not answer this page's requests**. A reader that
should be answered by Apple Wallet needs a server that holds the Apple-issued key and signs each DeviceRequest.

### Google: OpenID4VP 1.0 over the DC API (and `org-iso-mdoc` in Chrome)

Sources: OpenID for Verifiable Presentations 1.0, Final, 9 July 2025
(https://openid.net/specs/openid-4-verifiable-presentations-1_0.html), Appendix A and B.2.6.2; Google, "Online
acceptance of digital credentials"
(https://developers.google.com/wallet/identity/verify/accepting-ids-from-wallet-online) and the Digital ID FAQ
(https://developers.google.com/wallet/identity/verify/faq).

- Protocol identifiers: `openid4vp-v1-unsigned`, `openid4vp-v1-signed` (JWS compact), `openid4vp-v1-multisigned`
  (JWS JSON).
- `data` for unsigned is the request object itself: `response_type: "vp_token"`, `response_mode: "dc_api.jwt"`,
  `nonce`, `dcql_query`, `client_metadata`. `client_id` and `expected_origins` are for signed requests only.
- DCQL for an mdoc: `{ credentials: [{ id, format: "mso_mdoc", meta: { doctype_value }, claims: [{ path: [ns, el],
  intent_to_retain }] }] }`.
- Encryption: `client_metadata.jwks.keys` holds the page's P-256 key with `alg: "ECDH-ES"`, `use: "enc"`, a `kid`
  (Google requires `kid` and `alg`). The answer is `{ response: <compact JWE> }`, ECDH-ES direct, `enc` A128GCM by
  default (others only if listed in `encrypted_response_enc_values_supported`). Its payload is
  `{ vp_token: { <id>: ["<base64url DeviceResponse>"] } }`.
- SessionTranscript = `[null, null, ["OpenID4VPDCAPIHandover", sha256(cbor([origin, nonce, jwkThumbprint]))]]`.
  jwkThumbprint is the RFC 7638 SHA-256 thumbprint of the key the answer was encrypted to, or null with
  `response_mode: "dc_api"`. Tested byte for byte against the spec's example.
- Google also sends `client_metadata.vp_formats_supported.mso_mdoc` with `deviceauth_alg_values` and
  `issuerauth_alg_values` `[-7]`; we do too.

**Registration: required for Google Wallet in production.** Google's FAQ says "RPs need a PKI to sign requests",
"RPs need a new certificate signed by Google or a Verifier Registrar", and Google allowlists the registrar's root.
Its guide marks the `gw_rp_metadata_bytes` field in `client_metadata` as required, with values Google gives each
relying party, and says signed requests are required for cross-device flows. It shows unsigned requests only as a
fallback in sample code and does not say Google Wallet answers them in production. Testing outside launched regions
needs the tester's account allowlisted by Google. So **Google Wallet is not expected to answer this page's unsigned
requests either**. Wallets that accept unsigned requests (test wallets such as the open-source Multipaz and CMWallet
samples) should.

### From the integrator's research on #13

https://github.com/slavingia/gsa/issues/13#issuecomment-7706129678 adds, and this folder follows:

- Apple Wallet on the web needs an Apple-issued request-signing certificate through Apple Business (a request form,
  a brand, a DNS-verified domain; the certificate is valid 397 days). Without it Apple Wallet is not expected to
  appear. The Annex C path is built to the letter anyway, and signing is pluggable: `annexc.prepare` takes a
  `ReaderSigner` that is handed ReaderAuthenticationBytes (`#6.24(["ReaderAuthentication", SessionTranscript,
  ItemsRequestBytes])`) and returns the COSE_Sign1 that goes in `readerAuth`. A server holding the key would do that.
- Google Wallet sandbox testing needs no approval (two dedicated Android test devices and a @gmail.com account);
  production needs the Relying Party Onboarding Form and a Google-signed certificate. Whether production Google
  Wallet answers unsigned requests from a site that has not onboarded is unknown, so this page sends the unsigned
  OpenID4VP request and lets it try.
- AAMVA's VICAL must not be redistributed under its terms, so the public build may carry no AAMVA anchors. The screen
  then says the signature is valid and the issuer is "not on a trust list loaded here", rather than failing.

### What that means for this prototype

The real path is built and runs in any browser that has the API, but the two big wallets want a registered,
signed request. Until the reader is registered with Apple Business Connect and with Google (or a Verifier
Registrar), and a server signs requests, the screen will usually show that no ID came back, and then offer the
sample. The sample path exercises every step but the signature on the request.
