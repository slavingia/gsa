# Mobile ID verifier

A service an agency's backend calls to check a mobile driver's license or ID pass shown from a phone's wallet
through the browser's Digital Credentials API. It answers "this ID is real, from this state, shown from the phone
it was issued to, for this site, and here are the details you asked for", or says which check failed.

It is a sketch, not a hardened production service. Nothing here says Apple, Google, AAMVA or any agency has agreed
to it.

## Why a server

The app's "Ask for a mobile ID" screen opens and checks the answer in the page. That is fine for a demo, but an
agency's backend cannot trust a result a browser reports about itself. Here the key that opens the wallet's answer is
made on the server and never leaves it, and the checks run there.

## How it is called

```
agency page                 agency backend                 verifier
    |  "verify my ID"  -->       |  POST /v1/requests  -->       |  makes a key, builds the requests
    |  <-- requests ------------ |  <-- { id, requests } ------- |
    |  navigator.credentials.get({ mediation: 'required', digital: { requests } })
    |  -- { protocol, data } --> |  POST /v1/requests/{id}/response -->  opens, checks, forgets
    |                            |  <-- { ok, issuer, elements, checks } |
```

The browser never talks to the verifier. Every call carries the agency's API key as `Authorization: Bearer <key>`.

`POST /v1/requests` takes `{ "origin": "https://www.example.gov", "use": "age" | "birth" | "address", "protocols"?: [...] }`.
The origin must be one of that client's. It is bound into the session transcript, so an answer obtained on another
site fails. It returns `{ id, expiresAt, requests }`. Pass `requests` to the browser unchanged.

`POST /v1/requests/{id}/response` takes the `DigitalCredential` the browser returned, `{ protocol, data }`. It returns:

| Field | |
| --- | --- |
| `ok` | True only when every check passed and a trust list vouches for the issuer |
| `issuer` | The issuer's name, state, and which trust list vouched for it |
| `elements` | Only what was asked for, and only when `ok` is true |
| `checks` | Each check by name, passed or not, with a short reason |

A request can be answered once, within `VERIFIER_TTL_SECONDS` (default 300). Requests are held in memory, so run
one instance or put sticky routing in front of several.

The uses come from `expo/src/online/uses.ts`: over 21, name and birth date, or name and address. Each asks for no
more than it needs, with intent to retain false. To add a use, add it there.

## What it reuses

- `expo/src/online/annexc.ts` and `openid4vp.ts`: build the ISO 18013-7 Annex C (Apple Wallet) and OpenID4VP
  (Google Wallet) requests and open the encrypted answers.
- `expo/src/mdoc/verify.ts`: the ISO 18013-5 checks (issuer signature, each element's digest, document type,
  validity, certificate chain to a trusted root, and the phone's signature over this session).
- `signer/sign.mjs`: signs requests with the reader certificates, in process, when they are set up.

Because of that it is TypeScript with the app's dependencies. `npm run build` bundles it into one file,
`dist/server.mjs`, that runs on plain Node 22 with nothing installed.

## Run it

```sh
cd verifier && npm run build
KEY=$(openssl rand -hex 32)
echo "[{\"name\":\"example\",\"keySha256\":\"$(printf %s $KEY | shasum -a 256 | cut -d' ' -f1)\",\"origins\":[\"https://www.example.gov\"]}]" > /secure/clients.json
VERIFIER_CLIENTS_FILE=/secure/clients.json VERIFIER_VICAL_FILE=/secure/vical.cbor VERIFIER_VICAL_SIGNER_SHA256=<sha256 of AAMVA's signing certificate> node dist/server.mjs
```

It listens on `127.0.0.1:8788` (`HOST`, `PORT`). Put it behind HTTPS.

| Variable | |
| --- | --- |
| `VERIFIER_CLIENTS_FILE` | JSON list of `{ name, keySha256, origins }`. Only the key's SHA-256 is stored |
| `VERIFIER_VICAL_FILE`, `VERIFIER_VICAL_SIGNER_SHA256` | AAMVA's Verified Issuer CA List, and a pin on the certificate that signs it. Without the pin it will not start: the list's own signature proves nothing on its own |
| `VERIFIER_IACA_FILE` | Issuer roots not on AAMVA's list, as `npm run iaca` in `expo/` writes them |
| `APPLE_READER_*`, `GOOGLE_READER_*`, `GOOGLE_RP_METADATA` | The reader certificates, as in `signer/README.md`. Without them requests go unsigned, and Apple Wallet and Google Wallet will not answer |
| `VERIFIER_SAMPLE_TRUST=1` | Trusts the prototype's sample issuers. For trying it out only |

The log has one line per answer: client, protocol, document type, issuer and which checks failed. It never has a
name, date, address or any other element.

## Tests

`npm test` here (also run by `npm test` in `expo/`). The tests use the app's sample wallet to answer real requests in
both protocols, signed and unsigned, and check that an answer made for another origin fails, that nothing passes
without a trust list, that a request is answered once and expires, that a client asks only from its own origins,
and that the log carries no personal details. `npm run typecheck` checks the types.

## Before it could take real IDs

- Reader certificates from Apple and Google (`docs/approvals/`). Without them the wallets will not answer.
- AAMVA Digital Trust Service access for the VICAL, and the pin of its signer.
- Answers from real wallets in both protocols. The Annex C structures were built from Apple's sample and open
  implementations, not from ISO 18013-7 itself (see `expo/src/online/README.md`).
- Revocation. Document signer certificates are checked for dates and chain, not against a status list.
- A security review, an authority to operate, and shared session storage if it runs as more than one instance.
