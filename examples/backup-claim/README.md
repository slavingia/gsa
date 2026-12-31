# A backup form for unemployment claims

One small server that takes a claim while a state's main system is down. It sits behind
[the gateway](../../gateway/), on other machines than the claim system, and has no dependencies.
[The design](../../docs/continuity/README.md) says why, and what this does not solve. It is a concept with sample data.
No state has asked for it or agreed to it.

## Try the drill

```sh
node examples/backup-claim/demo.mjs     # then open http://127.0.0.1:8814/
```

That page has the state's switch. Turn it, open the claim site as a person would, and file. The claim shows on the
state's side. Bring the system back and the site asks you to sign in again. Login.gov is a mock on this computer.

## Run it

1. `node open.mjs keys <folder>` writes `reading.json` and `writing.json`. Only `writing.json` goes to this server.
2. Start the form:

```sh
BACKUP_PUBLIC_ORIGIN=https://claims.example.gov \
BACKUP_ORIGIN_TOKEN=... \
BACKUP_KEYS_FILE=writing.json \
BACKUP_CLAIMS_FILE=claims.jsonl \
node server.mjs
```

   `BACKUP_OFFICE` and `BACKUP_TIME_ZONE` set the name on the page and the clock on the receipt.
3. Point the gateway at it: `GATEWAY_STANDBY_ORIGIN`, the same token in `GATEWAY_STANDBY_ORIGIN_TOKEN`,
   `GATEWAY_STANDBY_RULES='/=public, /unverified=public, /claim=verified'`, and `profile:name` in
   `GATEWAY_VERIFIED_SCOPES`.
4. On the bad day, set `GATEWAY_STANDBY=1`.
5. After it, turn that off, set `GATEWAY_SESSIONS_AFTER` to the time, and read the claims on the state's own computer:
   `node open.mjs read reading.json claims.jsonl`.

`node --test` runs the tests.
