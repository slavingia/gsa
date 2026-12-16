# Notification service

A Node service, with no dependencies, that lets an agency reach a person's phone through the Login.gov app with one
API call. [The design](../docs/notifications/README.md) says why and what it protects.
[The API](../docs/notifications/openapi.yaml) is described there too.

Nothing here is an official Login.gov or GSA service, and no agency has agreed to it. The agencies, people and keys
are invented.

## Run it

```sh
node server.mjs                                  # http://127.0.0.1:8793/ opens the app, connected
node ../examples/agency-sender/send.mjs          # the IRS sends Jordan Rivera a notice
```

`http://127.0.0.1:8793/console/` is the console an agency's staff and Login.gov's reviewers would use, and
`/console/demo.html` shows it beside the app.

On first run it makes a Web Push (VAPID) key, a message key for each invented agency, an RSA key standing in for
the certificate of each integration that has not turned notifications on, and a secret for pairwise identifiers,
and writes them to `.data/keys.json`, which git ignores. Never commit that folder. `.data/audit.jsonl` is the log
and `.data/state.json` is everything else: phones, switches, sealed notices, templates, keys. It is written whole
and renamed into place, so the service carries on after a restart. It holds no word a person reads.

| Variable | |
| --- | --- |
| `HOST`, `PORT` | Where to listen. `127.0.0.1:8793`. |
| `NOTIFY_DEMO` | `0` turns off `/demo/agencies`, which hands out the invented agencies' private keys so the sender can run. It is only ever on when listening on this computer. |
| `NOTIFY_ORIGINS` | Other origins whose pages may call the phone's side of the API. Pages on this computer always may. |
| `NOTIFY_AUDIENCE` | The `aud` an agency's assertion must name. `login-notify`. |
| `NOTIFY_CONTACT` | The `sub` in the VAPID token: a URL or `mailto:` a push service can reach the operator at. |
| `NOTIFY_DATA_DIR` | Where keys, state and the log go. `.data`. |
| `NOTIFY_ADMIN_TOKEN` | A bearer token for the reviewer routes under `/admin/v1/`, for when the console's acted sign-in is off. |
| `NOTIFY_APNS_KEY_FILE`, `NOTIFY_APNS_KEY_ID`, `NOTIFY_APNS_TEAM_ID`, `NOTIFY_APNS_TOPIC` | Apple's signing key (`.p8`), its id, the team and the app's bundle id. With all four, a phone with an APNs token gets a push. `NOTIFY_APNS_SANDBOX=1` uses Apple's sandbox. |
| `NOTIFY_FCM_SERVICE_ACCOUNT` | The JSON key file of a Firebase service account. With it, a phone with an FCM token gets a push. |

## What is in it

| File | |
| --- | --- |
| `service.mjs` | The rules: who may send, to whom, what is stored, quiet hours, quotas, idempotency, states, the log. Also turning an integration on, trial mode, template review, keys, pausing, usage, and the snapshot. |
| `console/` | One page with no dependencies for staff and reviewers. Its sign-in is acted and exists only in demo mode. |
| `server.mjs` | HTTP, and the static pages for the demo. It logs a method, a path and a status, never a body. |
| `envelope.mjs` | Sealing and opening a message with Web Crypto. It runs in Node and in a browser. |
| `client.mjs` | What an agency needs: sign an assertion with a message key or the Login.gov certificate, fetch keys, seal, send, and manage its service. |
| `webpush.mjs` | Web Push: RFC 8291 encryption and a VAPID token (RFC 8292), with `node:crypto`. |
| `native.mjs` | The APNs and FCM requests and the code that sends them. Tested against local stand-ins. They have never reached Apple or Google. |
| `directory.mjs` | The invented integrations: six that send, three that have not turned it on, their templates and domains, the staff, the people and the limits. |

## Tests

```sh
node --test
```

They cover the seal, the refusal of plaintext, that no word a person reads is stored, logged or pushed, idempotency,
quotas, quiet hours, switches, scheduling, expiry, the assertion, the webhook signature, reports, the log's chain,
the Web Push round trip, and one run over HTTP with a stand-in push service. `partners.test.mjs` covers the
machine check on a lock-screen line, onboarding with a certificate, trial mode, review, going live, one identifier
per agency, template versions, key rotation, pausing, usage, a restart, the Apple and Google senders, webhook
retries, and the console's routes. `npm test` in `expo/` runs them too,
along with a test that the app and the service agree on the directory and open each other's envelopes.
