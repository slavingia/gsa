# Login.gov gateway

Puts Login.gov sign-in in front of a website without changing the website. The site's address points at the gateway.
The gateway sends anyone who is not signed in to Login.gov, and passes everyone else through with one signed header
that says who they are. A Node service with no dependencies, and the same code as a Worker.
[The design](../docs/gateway/README.md) says why, what it protects and where it stops.

Nothing here is an official Login.gov or GSA service, and no city, agency or company named here has asked for it or
agreed to it. It has run against a mock of Login.gov on one computer. It has never signed anyone in at Login.gov.

## Try it

```sh
node demo.mjs          # then open http://127.0.0.1:8800/
```

That starts three things on this computer: a mock of Login.gov, [an invented city's site](../examples/town-site/)
and the gateway in front of it. The home page is public, the permit form needs a sign-in, and the records request
needs a verified identity. Nothing is typed: the mock offers two invented people. Open the city's own port and its
protected pages refuse you, because you did not come through the gateway.

## Run it

1. `node keys.mjs` writes a private key, its certificate, a second key and a secret to `~/.login-gateway/`. Nobody
   runs `openssl`.
2. In the [Login.gov Partner Portal](https://developers.login.gov/testing/), create a configuration that uses
   OpenID Connect with `private_key_jwt`, upload `certificate.pem`, and add two redirect URIs on the site's own
   hostname: `/_login/callback` and `/_login/signed-out`.
3. Start the gateway where the site used to listen, and point it at the site.

```sh
GATEWAY_PUBLIC_ORIGIN=https://www.example.gov \
GATEWAY_ORIGIN=http://127.0.0.1:8080 \
GATEWAY_CLIENT_ID=urn:gov:gsa:openidconnect.profiles:sp:sso:agency:app \
GATEWAY_CLIENT_KEY_FILE=~/.login-gateway/client-key.pem \
GATEWAY_ASSERTION_KEY_FILE=~/.login-gateway/assertion-key.pem \
GATEWAY_SECRET_FILE=~/.login-gateway/secret.txt \
GATEWAY_RULES='/=public, /apply/*=signed-in, /records/*=verified' \
node server.mjs
```

| Variable | |
| --- | --- |
| `GATEWAY_PUBLIC_ORIGIN` | The site's own address. `https` only, except on this computer. |
| `GATEWAY_ORIGIN` | The server behind the gateway. Required for `server.mjs`. A Worker routed on the site's hostname leaves it out. |
| `GATEWAY_ISSUER` | Where to sign in. `https://idp.int.identitysandbox.gov`, the Login.gov sandbox, unless set. Production is `https://secure.login.gov`. |
| `GATEWAY_CLIENT_ID` | The issuer of the configuration in the Partner Portal. |
| `GATEWAY_CLIENT_KEY` | The private key (PKCS#8 PEM, RSA, 2048 bits or more) whose certificate is in the Partner Portal. |
| `GATEWAY_ASSERTION_KEY` | A P-256 private key (PKCS#8 PEM). It signs the header the site receives. |
| `GATEWAY_SECRET` | 32 random bytes, base64url. It seals the session cookie. |
| `GATEWAY_RULES` | Which paths need what. See below. |
| `GATEWAY_DEFAULT` | What a path with no rule needs: `signed-in` unless set. |
| `GATEWAY_SCOPES`, `GATEWAY_VERIFIED_SCOPES` | What to ask Login.gov for. `openid email`, and `openid email profile:verified_at` for a verified page. A Social Security number is refused. |
| `GATEWAY_VERIFIED_ACR` | The Login.gov service level a `verified` page asks for. `urn:acr.login.gov:verified` unless set. |
| `GATEWAY_SESSION_HOURS`, `GATEWAY_IDLE_MINUTES` | How long a session lasts, and how long it may sit unused. 12 and 30. |
| `GATEWAY_SITE_NAME` | What the gateway's few pages call the site. The hostname unless set. |
| `GATEWAY_PLAIN_HEADERS` | `1` also sends `Login-Gateway-User`, `Login-Gateway-Email` and `Login-Gateway-Verified`, for a site that cannot check a signature. |
| `GATEWAY_ORIGIN_TOKEN` | A value sent to the site on every request as `Login-Gateway-Origin-Token`, so the site can refuse anything that did not come through the gateway. |
| `GATEWAY_PRESERVE_HOST` | `1` sends the public hostname to the site instead of the site's own. |
| `GATEWAY_STANDBY` | `1` sends everyone to the backup server in place of the site. A person turns it on. It never turns itself on. |
| `GATEWAY_STANDBY_ORIGIN`, `GATEWAY_STANDBY_RULES`, `GATEWAY_STANDBY_ORIGIN_TOKEN` | The backup server, its own path rules and its own token. It is never sent the site's token, and the header it gets is not accepted by the site. |
| `GATEWAY_SESSIONS_AFTER` | A time. A sign-in from before it no longer counts, so everyone signs in again when a site reopens. |
| `HOST`, `PORT` | Where `server.mjs` listens. `127.0.0.1:8800`. |

Any of the three secrets can be given as a file with `_FILE` on the end of its name.

## Rules

```
GATEWAY_RULES='/=public, /about/*=public, /apply/*=signed-in, /records/*=verified'
```

- `public` passes through and tells the site nothing about who is looking.
- `signed-in` needs a Login.gov sign-in.
- `verified` needs an identity Login.gov has verified. Someone already signed in is sent back to Login.gov to verify.

`/apply` matches that one path. `/apply/*` matches it and everything under it. The longest rule wins. A path with no
rule needs a sign-in, so a page nobody thought about is closed, not open. Matching ignores case, repeated slashes,
`;parameters` and trailing dots, and an address that could be read two ways is refused.

## What the site receives

On a protected page, one request header, `Login-Gateway-Assertion`. It is a JWT signed with ES256 that lasts one
minute:

```json
{
  "iss": "https://www.example.gov",
  "aud": "https://www.example.gov",
  "sub": "b2d2d115-1d7e-4579-b9d6-f8e84f4f56ca",
  "email": "jordan.rivera@example.com",
  "email_verified": true,
  "verified": false,
  "acr": "urn:acr.login.gov:auth-only",
  "auth_time": 1796137200,
  "iat": 1796137260,
  "exp": 1796137320
}
```

`sub` is Login.gov's identifier for the person, and the thing to key a record on: an email address can change.
The gateway's public key is at `/_login/keys`. `verifyAssertion` in `core.mjs` is the whole check,
and [the sample site](../examples/town-site/server.mjs) uses it. Anything a visitor sends that starts with
`Login-Gateway-` is removed before the site sees the request.

The gateway keeps these addresses for itself:

| | |
| --- | --- |
| `/_login/start?to=/path` | A sign-in link for a public page. |
| `/_login/logout` | Sign out of the site, then offer to sign out of Login.gov. |
| `/_login/session` | For a page's own script: who is signed in, as JSON. For sites that cannot read a header. |
| `/_login/keys` | The public key that checks the header. |
| `/_login/callback`, `/_login/signed-out` | Where Login.gov sends people back. |

## As a Worker

`worker.mjs` is the same decision at an edge the site already sits behind, so nothing new has to be hosted.
`wrangler.toml` is its configuration and says how to add the three secrets. Routed on the site's hostname,
`fetch()` reaches the site's server and `GATEWAY_ORIGIN` is left out.

```sh
npx wrangler dev
```

It has run that way, in workerd, against the mock and the sample site. It has not been deployed.

## What is in it

| File | |
| --- | --- |
| `core.mjs` | The decision for every request, the sign-in with Login.gov, the session and the header. `fetch` and Web Crypto only. |
| `server.mjs` | The reverse proxy in Node. It logs a method, a path and a status, never a query, a header or a person. |
| `worker.mjs` | The same thing as a Worker. |
| `keys.mjs` | Makes the keys, the certificate and the secret. Web Crypto only, so it also runs in a browser. |
| `mock-login.mjs` | A stand-in for Login.gov that enforces the rules Login.gov publishes. For tests and the demo. |
| `demo.mjs` | The three servers above. |

## Tests

```sh
node --test
```

They cover the request Login.gov documents, parameter by parameter; the key the gateway proves itself with; an ID
token that is forged, expired, for another site, another sign-in or another code; a return this browser did not
start; a level lower than was asked for; key rotation; session lifetime and tampering; open redirects; paths a
server could read differently; forged headers; caching; the certificate, read back by Node and by `openssl`; and a
whole sign-in over HTTP in front of a real server, and again as a Worker. `npm test` in `expo/` runs them too.

## What it does not do

- It is a gate, not single sign-on. A site with its own accounts still asks people to log in to those unless it
  reads the header.
- `server.mjs` does not carry WebSockets.
- One hostname per gateway.
- It does not stop someone who can reach the site's server directly. Close that door: listen only on the gateway's
  network, or check the origin token or the signature, as the sample site does.
