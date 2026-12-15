# A reference credential issuer

A small issuer that speaks OpenID for Verifiable Credential Issuance 1.0 with the choices the High Assurance
Interoperability Profile makes. It has no dependencies. It exists so that an engineer at a state or at Login.gov
can read how the open issuance path works in an afternoon, and so the prototype has something real to receive
from. [`docs/issuance/`](../docs/issuance/) is the argument for it.

It is a concept. It stands in for Login.gov, the California DMV and Utah's digital identity program, and it is run
by none of them. No agency has seen it. Every record in it is invented. **Every key it signs with is a demo key,
made when it starts, that no verifier outside this folder trusts.** Its certificates say so in their subject.

Nothing here is certified, and nothing here has been through a conformance test. See [Conformance](#conformance).

## Run it

Node 22 or newer. Nothing to install.

```sh
node issuer/server.mjs
```

It listens on `http://127.0.0.1:8795` and prints an address for each stand-in.

To watch the prototype receive from it over HTTP, the check does the whole thing: it starts this server, opens the
built prototype in a headless browser, and walks the move from California to Utah against it.

```sh
cd expo && npm run export:web && python3 scripts/check_web.py --case issuer --shots /tmp/issuer-shots
```

To try it by hand, serve the built prototype at `/gsa/prototype/` (the address it is built for) and open it with
the issuer's address. From the folder that contains a clone named `gsa`:

```sh
python3 -m http.server 4391 --bind 127.0.0.1
# open http://127.0.0.1:4391/gsa/prototype/?start=move&issuer=http://127.0.0.1:8795
```

Without `?issuer=`, the prototype runs these same files inside the page and no request leaves the browser.

| Variable | Default | |
| --- | --- | --- |
| `HOST`, `PORT` | `127.0.0.1`, `8795` | |
| `ISSUER_ORIGIN` | the address it listens on | The public address, when it sits behind a proxy. It goes into every signed thing |
| `ISSUER_MODE` | demo | `strict` accepts only hardware key storage and a wallet attestation that says the app was verified. The prototype's browser wallet is then refused, which is the point |
| `WALLET_ORIGINS` | any | Comma-separated web origins allowed to call it from a browser |
| `ADMIN_TOKEN` | none | Needed to make offers and cancel credentials in strict mode |
| `ISSUER_DATA_DIR` | none | A folder outside this repository to keep the demo keys in between runs. Without it, keys are new each start |

## What it does

One program, three issuers, each at its own path with its own keys and metadata.

| Path | Stands in for | Issues | Format |
| --- | --- | --- | --- |
| `/login` | Login.gov | Verified person | SD-JWT VC |
| `/ca` | California DMV | `id_card` and `driver_license` | ISO 18013-5 mobile document |
| `/ut` | Utah's digital identity program | `state_identity` | SD-JWT VC |

The exchange, for the California ID card:

| | Request | What the issuer checks |
| --- | --- | --- |
| 1 | `GET /ca/offers/new` | Makes a credential offer. A real issuer would do this after the person signs in to its own site |
| 2 | `GET /.well-known/openid-credential-issuer/ca` and `/.well-known/oauth-authorization-server/ca` | Metadata: what is offered, which proofs are required |
| 3 | `POST /wallet-provider/wallet-attestation` | The wallet's maker vouches for this copy of the app. In a real deployment this is the wallet maker's server, not the issuer's |
| 4 | `POST /ca/par` | Pushed authorization request. The wallet attestation chains to a trusted wallet provider, its proof of possession is fresh and unused, PKCE uses S256, the scope is one the issuer offers |
| 5 | `GET /ca/authorize` | The issuer's own page. The person says yes here, not in the app |
| 6 | `POST /ca/token` | The code is unused and was given to this wallet. The PKCE verifier matches. A DPoP proof carries the server's nonce. The token is bound to the DPoP key |
| 7 | `POST /ca/nonce` | A one-time number for the proof |
| 8 | `POST /wallet-provider/key-attestation` | The wallet's maker vouches for the new key and says how it is stored |
| 9 | `POST /ca/credential` | The token is used with its own DPoP key, once. The proof is signed by the new key, for this issuer, with the fresh nonce. The key attestation covers that key and names acceptable storage |
| 10 | `GET /ca/status/1` | A signed status list. Anyone can read it |

Utah's stand-in adds one step before the person's approval: `POST /ut/proofing`. The issuer asks the wallet to
present the California ID and the Login.gov credential, verifies both signatures and both holder bindings,
compares the names and birth dates, and checks that the address is in Utah. When it then issues, it tells the
California stand-in, which marks its card canceled. That last part stands in for a state-to-state check and is
simply a function call between two tenants of one program.

The pre-authorized code flow, with a transaction code, is there too (`/login/offers/new?grant=pre-authorized&tx=1`).
The high-assurance profile requires the authorization code flow, so the state stand-ins refuse the other.

### An ID card is not a license with something missing

`/ca` offers `id_card` and `driver_license` as two credentials with two scopes. Both use the document type
`org.iso.18013.5.1.mDL`, as AAMVA's guidelines direct for an ID card, and the ID card's driving privileges are an
empty list. A wallet asks for the one the person holds. [The California page](../docs/issuance/pilot-california.md#an-id-card-not-a-license)
has the alternative.

## The files

| File | |
| --- | --- |
| `core.mjs` | Every endpoint, as one function from a request to a response. No network code |
| `server.mjs` | Puts `core.mjs` behind Node's HTTP server, with CORS |
| `profiles.mjs` | The three stand-ins, what each issues, and the invented record |
| `provider.mjs` | A wallet provider: the party that vouches for a wallet and its keys |
| `wallet.mjs` | The other side: a wallet that receives. The prototype uses it, and so do the tests |
| `sdjwt.mjs`, `mdoc.mjs`, `status.mjs` | The two credential formats and the status list |
| `jose.mjs`, `x509.mjs`, `cbor.mjs`, `bytes.mjs` | Signing, certificates and encodings, on Web Crypto |
| `sync.mjs` | Copies these into `expo/src/issuance/kit/`. A test fails when the copies differ |

Everything except `server.mjs` and `sync.mjs` uses only what a browser also has, which is how the static prototype
runs the same code.

## Tests

```sh
node --test issuer/
```

They run with the prototype's own tests too (`npm test` in `expo/`). Beyond the three happy paths, each of these
is refused, and a test holds the refusal:

- no wallet attestation, one from an untrusted provider, a reused proof of possession, one made for another issuer;
- a PKCE method other than S256, a wrong verifier, a code used twice, a code presented by another wallet;
- no DPoP proof, one for the wrong method, one without the server's nonce;
- a bearer token at the credential endpoint, or a DPoP key other than the token's;
- no key attestation, one that does not cover the key, one for another nonce, a nonce used twice;
- in strict mode, the browser wallet;
- at Utah's stand-in: nothing presented, the California ID missing, two credentials naming different people, a
  California ID already canceled;
- in the wallet: an issuer it does not know, a credential signed by a key it does not trust.

One test drives the whole exchange over real HTTP, including the issuer's HTML page.

## What a state would change

This is written to be read, not deployed. To make something real from it, a state would at least:

1. Replace the approval page with its own sign-in. That is where the state authenticates its resident.
2. Read from its own record system in place of `profiles.mjs`.
3. Hold signing keys in a hardware security module, under its own certificate authority.
4. Decide which wallet providers it trusts and load their certificates. That list is the state's policy.
5. Run in strict mode, and decide which key storage levels it accepts.
6. Have someone who has read ISO 18013-5 check `mdoc.mjs` against it.
7. Run the conformance tests.

## What it rests on

| Part | |
| --- | --- |
| OpenID4VCI 1.0 messages, HAIP 1.0 choices | Written against the two final specifications, which were read |
| ISO 18013-5 structures in `mdoc.mjs` | **From memory.** The standard is sold, not published, and was not read. No real verifier has checked a document this makes. The presentation transcript in particular is this folder's own reading |
| SD-JWT VC, Token Status List, DPoP, attestation-based client authentication | **From memory** of the IETF documents |
| Checking an iPhone's or an Android phone's attestation | **Not written.** The wallet provider accepts only a statement that the wallet is a browser, signs an attestation saying so, and refuses anything else |

## Conformance

The OpenID Foundation publishes a conformance suite with tests for an issuer and for a wallet under the
high-assurance profile. **It has not been run against this issuer or this wallet.** Two ways to run it exist, and
neither was possible in the session that wrote this:

- the Foundation's hosted suite needs a sign-in with a personal account and an issuer reachable from the internet;
- a local copy needs a container stack that did not fit on the machine.

So this folder makes no claim that it conforms, and nothing was submitted to the Foundation. Some things a run
would likely find are already known:

- the suite's issuer test does not cover the pre-authorized code flow, so that flow here is untested by anyone;
- the wallet attestation and key attestation here are signed by this folder's own wallet provider. A real run
  uses the suite's;
- `x5c` and metadata details were written from one reading of each specification, with no second implementation
  to compare against.

Running it is the first thing to do before anyone relies on this.
