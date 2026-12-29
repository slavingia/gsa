# Prove an income limit, with the amount sealed

A design concept by Sahil Lavingia. No agency has approved it or reviewed it. The programs are real and [their rules are linked](../.github/pr/verify/SOURCES.md#facts-from-other-agencies). None of them has agreed to take a proof, and every record is invented. The cryptography was written for this concept and nobody has reviewed it. Read [the boundaries](#boundaries) before relying on any of it.

[`INCOME.md`](INCOME.md) has the IRS sign one answer to one question. Here nobody signs an answer. The IRS app seals the amount on the phone, Login.gov signs the seal without being able to open it, and the wallet proves on the spot that the sealed amount is under a limit. The checker learns yes or no. The IRS learns nothing about where the proof is used, and its servers are not changed.

The same flow carries a fact from any agency whose app could seal it. [Five are built](#one-flow-five-agencies): the IRS, Social Security, the VA, Medicare and Utah's Medicaid agency. The income case below is the worked example, and the others differ only in the page that seals and the question that is asked.

## Who learns what

| | Sees | Never sees |
| --- | --- | --- |
| The IRS app, on the phone | The adjusted gross income it already shows the person | Where a proof is shown |
| Login.gov | That a verified person, through an app on its list, asked it to sign 8 seals for `agi`, a tax year and a return type | The amount, the limit, who asks, and whether a proof is ever shown |
| The wallet, on the phone | The amount, the 8 numbers that open the seals, and Login.gov's signature on each seal | |
| The checker | Yes or no to one listed question, the tax year, the return type, and the day the seal was signed and expires | The amount, a name, and anything from the return |
| The IRS's servers | Nothing new | That a seal or a proof exists |

Two checkers cannot match one person's answers by their seals, because each answer uses a different seal. Login.gov dates a seal by the day, so its dates say only which day it was signed.

## Try it

From the repository's root, serve the committed web export.

```sh
python3 expo/scripts/serve_wallet.py
```

Open [the IRS app's offer](http://127.0.0.1:4173/?start=sealed), or hold the opening screen and choose **Sealed income for a scholarship**. Jordan's sample income is within the limit there. **Sealed income over the limit** answers no.

1. **Add to America.** The page seals the amount, has the seals signed and checks the signatures. The card says Sealed amount and prints no figure.
2. **Answer a question.** Scan a checker's code, or use the center's question on a device without a camera. The wallet shows the question and the answer it would give before it makes anything.
3. **Answer with a code.** The proof takes about half a second. The code on screen is a real QR code. **See what they see** runs the checker's verification on the same bytes.

Served this way no Login.gov service runs, so the page acts Login.gov's signature with a key it makes for the visit and never stores. Everything else is real: the seals, the proof and the check.

### With a Login.gov service and a second device

`idp-mock` implements the two routes below. Start it so it accepts the wallet's origin, then open the wallet and the checker's page with the service named in the address.

```sh
IDP_FRONTEND=http://127.0.0.1:4173/ node idp-mock/server.mjs
```

- The person: `http://127.0.0.1:4173/?start=sealed&seal=http://127.0.0.1:4180`
- The front desk: `http://127.0.0.1:4173/?start=checker&seal=http://127.0.0.1:4180`

The desk shows a question as a code. The person scans it, answers, and shows a code back. The desk scans that and checks it on its own device against the public keys it fetched before anyone was asked anything. A browser gives a page the camera only on `localhost`, `127.0.0.1` or HTTPS.

A link can name a service on the same computer only. Any other host in `?seal=` is ignored, so a link cannot make the page take someone else's keys for Login.gov's. A build can name any host with `EXPO_PUBLIC_SEAL_SERVICE`.

## One flow, five agencies

Every fact is a whole number. A yes-or-no fact is sealed as 1 and asked with a limit of 1, so one proof and one format serve all of them. Each fact has one listed question with a fixed limit, and each question says which side of the limit is yes.

| Agency's app | Fact Login.gov signs | What is sealed for the sample person | Listed question | Who asks | Start |
| --- | --- | --- | --- | --- | --- |
| IRS | `agi` | 2025 adjusted gross income | $46,771 or less? | Ogden's Marshall White Center, its scholarship for a family of four | `sealed`, `sealed-over` |
| Social Security | `ssa_earnings` | 2025 earnings on the earnings record | $52,400 or less? | An apartment manager, the HOME program's income review for two people in Fayetteville, NC | `sealed-ssa` |
| VA | `va_rating` | Combined disability rating, 40% | 10% or more? | A Utah county, the veteran property tax exemption | `sealed-va` |
| Medicare (CMS) | `medicare_b` | Enrolled in Part B | Enrolled? | An insurer, a Medigap application | `sealed-medicare` |
| Utah Workforce Services | `medicaid_ut` | Covered by Medicaid | Covered? | A phone company, the Lifeline discount | `sealed-utah` |

To show one agency its own case, open its start for the person's side and `?start=checker&ask=<fact>` for the checker's, both with `&seal=` as [below](#with-a-logingov-service-and-a-second-device). On the checker's page **Ask something else** lists all five.

What holds for each of them:

- The agency's page shows the figure it already holds and seals it on the phone. After that the figure is on no screen of the wallet, in no code and in no request. The VA proof says "10% or more" and not 40%. The Medicare proof carries no Medicare number, and the Medicaid proof no case.
- Login.gov is sent the fact's name, a year, a status and eight seals. For the four new facts the status is `current`.
- Each agency's app may ask for seals of its own fact only. A seal signed as one fact answers no question about another: the wallet refuses, and so does each checker, because the fact is inside what Login.gov signed.
- Only `agi` has a card, shared with [`INCOME.md`](INCOME.md). The others are kept under **Sealed proofs** on Share.
- A yes-or-no fact that is not true is not sealed at all. The agency's page is not offered, so there is no proof of "not enrolled" to be asked for.

What is invented: every checker, every program and every limit. No real property tax relief, rent review, Medigap rule or utility discount is described, and the thresholds are not taken from one. None of these agencies has been asked, and nothing here says how any of them would fit this to its own confidentiality rules (38 U.S.C. 5701 for VA records, the Privacy Act and Social Security's rules for earnings, HIPAA and the Medicaid confidentiality rules for coverage). A fact that changes during the year, like coverage or a rating, is only as fresh as its seal, which lasts 30 days.

## How it works

Everything is over the NIST P-256 curve with SHA-256, the same primitives the rest of the app uses.

**Sealing.** A seal is a Pedersen commitment `C = v·G + r·H`, where `v` is the amount in whole dollars, `r` is a random number that only the phone knows, `G` is the curve's base point and `H` is a second point nobody knows the logarithm of. The IRS app makes 8 seals of the same amount with 8 different `r`. A seal shows nothing about `v`, and it cannot be opened to a different amount.

**Signing.** Login.gov signs each seal as a compact JWS (ES256). It checks that the request comes from a verified person through an app on its list, and that each seal is a point on the curve. It is not sent the amount or any `r`.

```
header   {"alg":"ES256","typ":"sealed-fact+jwt","kid":"<key id>"}
claims   {"iss":"<Login.gov>","fact":"agi","year":2025,"status":"joint","seal":"<33-byte point, base64url>","iat":<day>,"exp":<day + 30 days>}
```

Key order is fixed and nothing else may be present. `iat` is midnight UTC of the day of signing.

**Asking.** A checker shows `LGR1:` followed by base45 of this JSON, in this key order. The nonce is 16 random bytes. A question is good for five minutes.

```
{"v":1,"verifier":"Marshall White Center","purpose":"Marshall White Center scholarship","fact":"agi","year":2025,"limit":46772,"nonce":"<base64url>","iat":<seconds>}
```

The wallet answers only questions on its list (`PROGRAMS` in `src/zk/sealed.ts`). The list has one entry, so nobody can move the limit about and ask again to find the amount.

**Answering.** The wallet takes one unused seal. If the amount is under the limit it proves that `limit − 1 − v` is between 0 and 2³² − 1, and otherwise that `v − limit` is. Either statement is about a commitment anyone can compute from the seal and the limit, so the checker needs nothing but the seal. The proof is a Bulletproofs range proof (Bünz and others, 2018) of 32 bits: 622 bytes. Its challenges are derived from the question's exact text, the signed seal and the answer, so a proof holds for one question and one answer and cannot be shown to another.

The answer is `LGP1:` followed by base45 of:

```
version (1) | under (1) | nonce (16) | kid length (1) | kid | claims length (2) | claims JSON | signature (64) | proof (622)
```

About 880 bytes, a QR code of 101 squares a side.

**Checking.** The checker's device confirms the nonce is its own, Login.gov's signature on the claims, the dates, and the proof. It contacts nobody. `src/zk/sealed.ts` has `check`, and [`scripts/sealed_verify.py`](scripts/sealed_verify.py) is a second checker in plain Python that shares no code with the app.

The generators, the transcript and the byte layout are pinned in `src/zk/group.ts`, `src/zk/range.ts` and the tests in `src/zk/sealed.test.ts`. The Python checker rebuilds them from their labels and fails if they differ.

## What Login.gov serves

Two routes. [`docs/idp-api/openapi.yaml`](../docs/idp-api/openapi.yaml) has the schema, and [slavingia/identity-idp](https://github.com/slavingia/identity-idp) has a draft of both in Rails.

| Route | Who calls it | What it does |
| --- | --- | --- |
| `POST /api/sealed_facts/seals` | An agency's app, with the access token it got when the person signed in | Signs up to 16 seals for a fact the app is listed for. Refuses an unverified person, an app not on the list, anything that is not a point on the curve, and a request that carries any other field. |
| `GET /api/sealed_facts/keys` | Anyone | The public keys seals are signed with. A checker needs nothing else from Login.gov. |

Seals are signed with a key of their own, so a seal can never be taken for an ID token.

## What an agency's app does

No agency’s real app is in this repository, so `america/app/seal.tsx` draws each agency's side from `src/sealing.ts`. Each is a guess at that screen. No agency's app is changed by any of this. For the IRS, the real one would:

1. Read the adjusted gross income, tax year and filing status it already shows the person.
2. Call `sealAmount(amount)` for 8 seals and the numbers that open them.
3. Send the seals, the year and the return type to `POST /api/sealed_facts/seals` with the person's access token and the app's attestation.
4. Call `acceptSeals(...)` to confirm Login.gov signed exactly those seals.
5. Hand the amount, the opening numbers and the signed seals to America on the same phone, and keep none of it.

`src/zk/` is plain TypeScript with two dependencies, `@noble/curves` and `@noble/hashes`, and can be used from the IRS app as it is. Step 5 is not built: in this prototype both sides are one page. The app hand-off in [`INCOME.md`](INCOME.md#paired-ios-simulator) is the place to add it.

## Boundaries

- **Nobody has reviewed the cryptography.** The range proof was written for this concept on top of `@noble/curves`. It is not constant time. No standard from NIST covers range proofs, and whether a federal system may rely on one is a question this does not answer. A real build needs an audited library and a review.
- **Login.gov vouches for the app, not the amount.** It signs whatever seal a listed app sends for a verified person. That the seal holds the true figure rests on the IRS app being the real, unmodified app, which is what app attestation is for. A stronger version has the IRS's servers sign the seal. That is the backend change this design avoids.
- **Login.gov could recognise a seal it signed.** If a checker sent a seal back, Login.gov could tell whose it was. The checker has no reason to and the design never does it, but only a blind or anonymous-credential signature would make it impossible.
- **The answer is not tied to the person holding the phone.** A fresh nonce stops an old code being shown again. It does not stop someone else's phone answering. A real program would check who is in front of it, as it does today.
- **The checker is not authenticated.** Anyone can show a listed question. With one question and one limit that reveals one yes or no, and only if the person agrees. A longer list has to be curated so that its limits cannot be combined to narrow an income down.
- **Last year's income is not this year's.** It can miss a job loss, and a joint return covers both spouses. The [sources and assumptions](../.github/pr/verify/SOURCES.md#a-sealed-income-amount) say where a real program needs more. The app is never the only way to ask.
- **Return information is confidential by law.** Here the person's own phone works on their own figure and shows one answer at their direction. Whether that fits 26 U.S.C. 6103 and the IRS's own rules has not been put to counsel.
- **Not run on a phone.** Proving takes about 0.4 seconds in Node on a cloud machine and checking about 0.04. It has not been timed in Hermes, where a native module may be needed. The native scanner (`components/scanner.tsx`) has never been compiled. The code has been read by a browser's camera only from a still picture, never from a phone's screen across a desk.
- **The card lasts for the visit.** Refreshing starts over, as everywhere in this prototype. A real wallet would keep the opening numbers in storage the device protects.

## Check it

```sh
cd expo
npx tsx --require ./scripts/stub-images.cjs --test src/zk/*.test.ts   # the proof, the format, the refusals
node --test ../idp-mock/*.test.mjs                                   # the two routes
python3 scripts/check_web.py --case sealed                            # the screens for all five, alone and with two devices
```

The browser check walks the flow at both phone heights. It then starts `idp-mock` and two browsers whose cameras are fed each other's code, reads the code off the page square by square, verifies it with the Python checker, and confirms that no request carried the amount. It also shows an answer to the next question, which must be refused. Then it seals each other agency's fact through the service, has the second device ask that agency's question, and shows each answer to a question about a different fact, which the Python checker must refuse.
