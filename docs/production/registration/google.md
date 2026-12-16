# Google: Verify with Google Wallet

Not submitted. Google has not seen this.

## Who applies

Someone who can bind Login.gov: sending Google’s Relying Party Onboarding Form accepts its Relying Party Terms of Service.

## What is requested and created

| Item | What | Who |
| --- | --- | --- |
| Onboarding form | Linked from [Google’s onboarding page](https://developers.google.com/wallet/identity/verify/relying-party-onboarding) | A person who can accept the terms |
| Request-signing key and CSR | A P-256 key made and kept on Login.gov’s server; only the CSR is uploaded. `docs/approvals/make-csr.sh google <domain> "<entity>"` makes one | Login.gov engineering |
| Signed certificate and `gw_rp_metadata_bytes` | Returned by Google; the server signs each OpenID4VP request with the certificate and includes the metadata | Google returns; Login.gov holds |

Google’s documentation says requests through its API are free of charge, and that sandbox testing needs no approval.

## The form

Start from [`docs/approvals/google-relying-party-onboarding.md`](../../approvals/google-relying-party-onboarding.md), with these answers changed for this app:

| Field | Answer |
| --- | --- |
| Credentials requested | ID pass (`com.google.wallet.idcard.1`), and as ISO photo ID (`org.iso.23220.photoid.1`) |
| Attributes | Given name, family name, date of birth, document number, document expiry |
| Intent to retain | False for every attribute |
| Protocol | OpenID4VP 1.0 over the Digital Credentials API, signed request, through Android Credential Manager in the app |
| Android package and signing certificate hash | `[[ANDROID PACKAGE]]`, `[[SHA-256]]` |
| Use case | As in [the shared answers](README.md) |
| Sandbox video | `[[A RECORDING FROM A REAL PHONE; NONE EXISTS]]` |
| Organization, contact, display name, logo, privacy policy, terms, origins | `[[…]]` |

## Not known

- The review time for this app. The existing draft records “about three to five business days” from Google’s page as read on 2026-12-14.
- Whether an ID pass releases the document number.
- Whether the names in the Kotlin match the released `androidx.credentials` library: it was not compiled.

## Sources

- Google, [Verify with Google Wallet: overview](https://developers.google.com/wallet/identity/verify)
- Google, [Online acceptance of digital credentials](https://developers.google.com/wallet/identity/verify/accepting-ids-from-wallet-online)
- Google Wallet Help, [Create an ID pass with your passport](https://support.google.com/wallet/answer/15284332)

## State of the code

The Android path in `expo/modules/login-device/android/` is written and has never been compiled or run: no Android SDK on the machine, no onboarding, no phone. The server does not write a signed request yet, so the app is never offered this step.
