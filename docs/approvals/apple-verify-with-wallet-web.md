# Verify with Wallet on the web: request draft

What it unlocks: Apple Wallet answers this site's request in Safari. Apple's developer page says Apple Wallet
needs the request authenticated with ReaderAuth and "You get this request authentication certificate from Apple
Business Connect." The certificate is valid 397 days.

The signing side is built and tested with a test CA: `signer/` returns a DeviceRequest 1.1 with `readerAuthAll`.
It has not been run against Apple Wallet.

## 1. Brand

Do `apple-business-brand.md` first. The request hangs off an approved brand.

## 2. Request form

| Question | Answer |
| --- | --- |
| Purpose | `[[AGE VERIFICATION / IDENTITY VERIFICATION]]` |
| Country | United States |
| Document types | Driver's license or state ID |
| Goods or services | `[[WHAT THE SITE PROVIDES]]` |
| How this is done today | `[[THE CURRENT PROCESS, FOR EXAMPLE: PHOTO OF A LICENSE AND A SELFIE]]` |
| Data elements | From `expo/src/online/uses.ts`: age over 21; or family name, given name, birth date; or family name, given name, street, city, state, ZIP code. Ask for the smallest set the service needs: `[[WHICH]]` |
| Will the site retain any element | No. Every request is sent with intent to retain false, and `signer/` refuses to sign one that says otherwise. `[[CHANGE ONLY IF THE REAL SERVICE MUST KEEP SOMETHING]]` |
| Privacy policy URL | `[[URL]]` |
| Third parties and their privacy policy URLs | `[[NONE, OR A LIST]]` |

## 3. Domain

Up to five domains or subdomains, one root domain per brand. The TXT record must stay in place.

1. In Apple Business, add `[[FULLY QUALIFIED DOMAIN, FOR EXAMPLE verify.example.gov]]`.
2. Apple shows a TXT value. At the DNS host for the root domain, add: name `[[AS APPLE SHOWS]]`, type `TXT`,
   value `[[AS APPLE SHOWS]]`.
3. Check it has spread: `dig +short TXT [[NAME]]`.
4. Press verify in Apple Business. Do not remove the record afterwards.

`slavingia.github.io` cannot be verified this way. The site has to be served from the domain above.

## 4. CSR

```sh
docs/approvals/make-csr.sh apple [[FULLY QUALIFIED DOMAIN]] "[[LEGAL ENTITY NAME]]"
```

The key is written to `~/.reader-keys/apple/`, never into the repository. Upload only the `.csr`.

**Ask Apple first:** its guide asks for a CSR "2048-bit or larger", in PEM, with the domain as the common name.
"2048-bit" reads like an RSA key, but ISO 18013-5 reader authentication uses ECDSA or EdDSA, and `signer/` signs
ES256. The script makes a P-256 key. If Apple's form rejects it, stop and ask which key type the certificate must
have; do not submit an RSA CSR without knowing the signer can use it.

## 5. After Apple issues the certificate

1. Save it, leaf first then any intermediates, as `~/.reader-keys/apple/apple-reader-chain.pem`.
2. Run the signer with `APPLE_READER_KEY_FILE`, `APPLE_READER_CERT_FILE` and `READER_ORIGINS=https://[[DOMAIN]]`.
3. Build the site with `EXPO_PUBLIC_READER_SIGNER=https://[[SIGNER HOST]]` and serve it from the verified domain.
4. Run `device-test-script.md`, section D. Put a renewal reminder at 360 days.
