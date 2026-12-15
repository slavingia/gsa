# Reader signer

A small Node service, with no dependencies, that signs one mobile ID request per call. It exists because the key
that Apple Wallet and Google Wallet want a request signed with cannot live in a static page.

Nothing here says Apple or Google has issued this project a certificate. Until they do, the only keys it can hold
are test keys that no production wallet trusts.

## What it signs

| Route | For | What comes back |
| --- | --- | --- |
| `POST /sign/org-iso-mdoc` | ISO 18013-7 Annex C (Safari, Apple Wallet) | `{ deviceRequest }`: a DeviceRequest, version 1.1, with `readerAuthAll` and `deviceRequestInfo` |
| `POST /sign/openid4vp` | OpenID4VP 1.0 (Chrome, Google Wallet) | `{ request }`: a JWS compact request object for `openid4vp-v1-signed` |
| `GET /health` | | Which of the two has a key loaded |

It builds the signed structure itself from a short list of inputs; it never signs bytes a caller hands it.

- **Origin.** The browser's `Origin` header must be on `READER_ORIGINS`. It goes into the Annex C SessionTranscript
  and into `expected_origins`, so a signature made for one site is useless on another.
- **Nonce.** The page's nonce is inside `encryptionInfo` (Annex C) or the request (OpenID4VP), at least 16 bytes,
  and the signature covers it.
- **Policy.** Only the document types and elements in the policy are signed, and only with intent to retain false.
  The default policy is the three uses the app has. `READER_POLICY_FILE` replaces it.
- **Answer key.** The answer must be encrypted to a P-256 public key the page made. The service never sees the
  answer.

## Run it

```sh
READER_ORIGINS=https://example.gov \
APPLE_READER_KEY_FILE=/secure/apple-reader-key.pem APPLE_READER_CERT_FILE=/secure/apple-reader-chain.pem \
GOOGLE_READER_KEY_FILE=/secure/google-reader-key.pem GOOGLE_READER_CERT_FILE=/secure/google-reader-cert.pem \
GOOGLE_RP_METADATA=<the gw_rp_metadata_bytes string Google gave you> \
node server.mjs
```

It listens on `127.0.0.1:8787` (`HOST`, `PORT`). Put it behind HTTPS. Build the app with
`EXPO_PUBLIC_READER_SIGNER=https://signer.example.gov` and the "Ask for a mobile ID" screen uses it; without that
variable, or when the service refuses or is down, the page sends the unsigned request it sends today.

Keys are PEM files (PKCS#8 or SEC1, P-256) named by environment variables, never files in this repository. The
certificate file is the leaf first, then any intermediates; a self-signed root at the end is left out of what is sent.

| Certificate | Where it comes from | Variables |
| --- | --- | --- |
| Apple Wallet on the web | Apple Business, after the request in `docs/approvals/apple-verify-with-wallet-web.md` | `APPLE_READER_*` |
| Google Wallet, production | Google signs your CSR after the Relying Party Onboarding Form (`docs/approvals/google-relying-party-onboarding.md`) | `GOOGLE_READER_*`, `GOOGLE_RP_METADATA` |
| Google Wallet, sandbox | Google publishes a test key, certificate and metadata on its sandbox page; copy them into files outside the repository | `GOOGLE_READER_*`, `GOOGLE_RP_METADATA` |
| Local trial | `node dev-ca.mjs ~/.reader-signer-test localhost` makes a test CA and reader certificate no wallet trusts | either |

## Tests

`node --test` (also run by `npm test` in `expo/`). They use a test CA made on the spot, check each signature with
the certificate's key, check that another origin or another nonce does not verify, and check the refusals.
`expo/src/online/signed.test.ts` runs the app's page code and sample wallet against this service's functions.

## What is checked against a source, and what is not

| Thing | Status |
| --- | --- |
| DeviceRequest 1.1 shape: `version`, `docRequests`, `readerAuthAll`, `deviceRequestInfo`, protected header `{1: -7}`, `x5chain` in the unprotected header | Same keys, order and header bytes as Apple's published sample request (tested) |
| What `readerAuthAll` signs: `#6.24(bstr .cbor ["ReaderAuthenticationAll", SessionTranscript, [ItemsRequestBytes], DeviceRequestInfoBytes or null])` | From the open-source Multipaz implementation (`DeviceRequest.kt`). ISO 18013-5 second edition is paywalled and was not read. Apple's sample signature could not be reproduced because the origin it was signed for is not published. **Not confirmed against Apple Wallet.** |
| `deviceRequestInfo.useCases` with several documents as alternatives (`documentSets: [[0], [1]]`) | One document matches Apple's sample. Alternatives follow Multipaz. Not confirmed. The app asks Annex C for one document, so this is not on the path Apple Wallet sees. |
| JWS header `alg ES256`, `typ oauth-authz-req+jwt`, `x5c` in standard base64 with padding; `client_id` `x509_hash:` + base64url SHA-256 of the DER certificate; `expected_origins`; `{ request: <JWS> }` as the `data` | As Google's "Online acceptance" guide shows them (read 2026-12-14) |
| `gw_rp_metadata_bytes` inside `client_metadata` | As Google's guide says. The value is Google's to give. |
| Key type for Apple's certificate | Apple's guide asks for a CSR of "2048-bit or larger", which reads like RSA, while ISO 18013-5 reader authentication is ECDSA or EdDSA. This service signs ES256 only. **Ask Apple which key type the certificate must have before generating the production CSR.** |
