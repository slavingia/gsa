# Notification service

A Node service, with no dependencies, that lets an agency reach a person's phone through the Login.gov app with one
API call. [The design](../docs/notifications/README.md) says why and what it protects.
[The API](../docs/notifications/openapi.yaml) is described there too, and [writing back](../docs/notifications/messages.md) covers conversations and replies.

Nothing here is an official Login.gov or GSA service, and no agency has agreed to it. The agencies, people and keys
are invented.

## Run it

```sh
node server.mjs                                  # http://127.0.0.1:8793/ opens the app, connected
node ../examples/agency-sender/send.mjs          # the IRS sends Jordan Rivera a notice
node ../examples/agency-sender/converse.mjs      # the State Department asks a question and answers the reply
```

On first run it makes a Web Push (VAPID) key, a signing key and a reply key for each invented agency and a secret for pairwise identifiers,
and writes them to `.data/keys.json`, which git ignores. Never commit that folder. `.data/audit.jsonl` is the log.
Everything else is kept in memory and is gone on restart.

| Variable | |
| --- | --- |
| `HOST`, `PORT` | Where to listen. `127.0.0.1:8793`. |
| `NOTIFY_DEMO` | `0` turns off `/demo/agencies`, which hands out the invented agencies' private keys so the sender can run. It is only ever on when listening on this computer. |
| `NOTIFY_ORIGINS` | Other origins whose pages may call the phone's side of the API. Pages on this computer always may. |
| `NOTIFY_AUDIENCE` | The `aud` an agency's assertion must name. `login-notify`. |
| `NOTIFY_CONTACT` | The `sub` in the VAPID token: a URL or `mailto:` a push service can reach the operator at. |
| `NOTIFY_DATA_DIR` | Where keys and the log go. `.data`. |

## What is in it

| File | |
| --- | --- |
| `service.mjs` | The rules: who may send, to whom, what is stored, quiet hours, quotas, idempotency, states, conversations and replies, the log. |
| `server.mjs` | HTTP, and the static pages for the demo. It logs a method, a path and a status, never a body. |
| `envelope.mjs` | Sealing and opening a message with Web Crypto. It runs in Node and in a browser. |
| `client.mjs` | What an agency needs: sign an assertion, fetch keys, seal, send, open a conversation, collect and open replies. |
| `webpush.mjs` | Web Push: RFC 8291 encryption and a VAPID token (RFC 8292), with `node:crypto`. |
| `native.mjs` | The APNs and FCM requests. Written and tested for shape. Nothing sends them. |
| `directory.mjs` | The invented agencies, their templates and domains, the people and the quotas. |

## Tests

```sh
node --test
```

They cover the seal, the refusal of plaintext, that no word a person reads is stored, logged or pushed, idempotency,
quotas, quiet hours, switches, scheduling, expiry, the assertion, the webhook signature, reports, the log's chain,
the Web Push round trip, and one run over HTTP with a stand-in push service. `npm test` in `expo/` runs them too,
along with a test that the app and the service agree on the directory and open each other's envelopes.

`threads.test.mjs` covers [conversations](../docs/notifications/messages.md): a reply sealed to the agency and signed by the phone, refusal of plaintext and of a reply signed for another conversation, that no word of a reply is stored in the clear, logged or sent to a webhook, the quota exemption for answering, read receipts by the person's choice, muting, expiry, and one conversation over HTTP.
