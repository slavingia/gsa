# Apple Business Register brand

With a registered brand, the iPhone's reader sheet shows the organization's name and logo instead of a generic
reader. It is also the first step for Verify with Wallet on the web.

## What Apple asks for

| Field | Value |
| --- | --- |
| Organization's legal name | `[[LEGAL ENTITY NAME]]` |
| D-U-N-S number or other proof Apple asks for | `[[NUMBER]]` |
| Brand name shown to people | `[[DISPLAY NAME]]` |
| Logo | `[[SQUARE LOGO FILE, PER APPLE'S SIZE RULES]]`. Do not use a Login.gov, GSA or agency mark unless that agency is the applicant. |
| Website | `[[URL]]` |
| Administrator | `[[NAME, EMAIL]]` |
| Public signing key for reader tokens | Made in the step below |

## Reader tokens (code not written)

To show the brand, the app passes `MobileDocumentReader.prepare(using:)` a short-lived token that a server signs:
a JWT naming the brand ID, the key ID and the reader instance ID, audience `apple-identityservices-v1`, expiring
within five minutes. Apple gives the brand ID and key ID after registration, so the minting route was not written.
It belongs in `signer/` beside the other two routes, with its own key:

```sh
openssl genpkey -algorithm EC -pkeyopt ec_paramgen_curve:P-256 -out ~/.reader-keys/apple/reader-token-key.pem
openssl pkey -in ~/.reader-keys/apple/reader-token-key.pem -pubout -out ~/.reader-keys/apple/reader-token-public.pem
```

Upload the public half only. `[[CONFIRM THE KEY TYPE APPLE'S FORM ASKS FOR BEFORE GENERATING]]`
