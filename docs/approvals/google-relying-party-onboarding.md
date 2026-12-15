# Google Wallet Relying Party Onboarding Form: answers draft

Form: linked from https://developers.google.com/wallet/identity/verify/relying-party-onboarding . **Submitting it
accepts Google's Relying Party Terms of Service**, so someone who can bind the organization must be the one to
press submit. Review takes about three to five business days. Google returns a signed certificate and a
`gw_rp_metadata_bytes` string.

This covers online requests only. Google says in-person mDL reads need no onboarding.

## 1. CSR

```sh
docs/approvals/make-csr.sh google [[FULLY QUALIFIED DOMAIN]] "[[LEGAL ENTITY NAME]]"
```

Google asks for a CSR from a production P-256 ECDSA key, which is what the script makes. The key is written to
`~/.reader-keys/google/`. Upload only the `.csr`.

## 2. Form answers

| Field | Answer |
| --- | --- |
| Organization | `[[LEGAL ENTITY NAME]]` |
| Contact | `[[NAME, EMAIL]]` |
| Display name | `[[NAME PEOPLE WILL SEE ON THE CONSENT SCREEN]]` |
| Logo URL | `[[HTTPS URL OF A LOGO THAT FOLLOWS GOOGLE'S BRAND GUIDELINES]]` |
| Privacy policy URL | `[[URL]]` |
| Terms of service URL | `[[URL]]` |
| Website origins | `https://[[DOMAIN]]` |
| Android package and signing certificate hash, if the app is included | `com.sahillavingia.walletconcept`, `[[SHA-256 OF THE RELEASE SIGNING CERTIFICATE]]`. The Android app has not been built; leave it out until it has. |
| Use case | `[[AGE CHECK / IDENTITY CHECK FOR WHAT SERVICE]]` |
| Credentials requested | Driver's license or state ID (`org.iso.18013.5.1.mDL`), ID pass (`com.google.wallet.idcard.1`) and ID pass as ISO photo ID (`org.iso.23220.photoid.1`), as Google asks during its migration |
| Attributes requested | `age_over_21`; or `family_name`, `given_name`, `birth_date`; or those plus `resident_address`, `resident_city`, `resident_state`, `resident_postal_code` (license only). `[[THE SMALLEST SET THE SERVICE NEEDS]]` |
| Intent to retain | False for every attribute |
| Protocol | OpenID4VP 1.0 over the Digital Credentials API, signed request (`openid4vp-v1-signed`), `response_mode` `dc_api.jwt` |
| Production CSR | The `.csr` from step 1 |
| Sandbox video | The recording from `google-video-shot-list.md` |

## 3. After Google answers

1. Save the signed certificate as `~/.reader-keys/google/google-reader-cert.pem`.
2. Run the signer with `GOOGLE_READER_KEY_FILE`, `GOOGLE_READER_CERT_FILE` and `GOOGLE_RP_METADATA` set to the
   production string. The `client_id` is recomputed from the certificate on its own.
3. Rebuild without the sandbox root: `npm run iaca` (no `--sandbox`).
4. Switch phone 2 back to PRODUCTION and run `device-test-script.md`, section E.
