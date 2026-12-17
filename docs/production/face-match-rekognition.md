# The face check through Amazon Rekognition, for testing

After a chip read, the person’s live face is compared with the portrait on the chip. This page is one way to do that, built end to end for a trial: Amazon Rekognition’s Face Liveness and `CompareFaces`, decided on the server. It extends [the vendor comparison](face-match-vendors.md) and [the contract](login-gov-changes.md#the-face-picture). It is Sahil’s decision of 2026-12-16, for testing. It is off in every default and production build. Nobody at Login.gov, GSA, AWS or NIST has reviewed or agreed to it.

**No call to AWS has been made.** No account was opened or used, no role, key or policy was created, and no credential exists in this repo. Everything below the next section has run only against a stub that answers in the shapes AWS documents.

## Going live: one step, not run

Do this only with an AWS account you choose, and only with your own face and your own passport. Live mode sends pictures of your face, and the portrait from your passport’s chip, to Amazon Rekognition in that account’s region. Read [what AWS keeps](#what-is-kept) first.

1. In that account create two things (the JSON is under [Permissions](#permissions)): a role `login-liveness-client` that can only start a liveness stream, and a server identity that can create a session, read its result, compare two faces, and assume that role.
2. Put the server identity’s keys in a file outside any repo, readable only by you: `{"accessKeyId":"…","secretAccessKey":"…"}`.
3. Run:

```sh
cd idp-mock
LOGIN_FACE_MATCH=rekognition \
LOGIN_FACE_MODE=live \
LOGIN_FACE_AWS_REGION=us-east-1 \
LOGIN_FACE_AWS_CREDENTIALS=file:$HOME/.login-face-trial/keys.json \
LOGIN_FACE_CLIENT_ROLE_ARN=arn:aws:iam::<ACCOUNT ID>:role/login-liveness-client \
LOGIN_FACE_SIMILARITY_THRESHOLD=90 \
LOGIN_FACE_LIVENESS_THRESHOLD=80 \
LOGIN_FACE_JP2_CONVERT=sips \
LOGIN_FACE_RESULTS=$HOME/.login-face-trial/results.jsonl \
IDP_PORT=4380 IDP_ORIGINS=http://127.0.0.1:8081 \
node server.mjs
```

The two thresholds are trial values so that the run produces verdicts. They are not a recommendation and nothing supports them; see [Thresholds](#thresholds). Replace `LOGIN_FACE_MODE=live` with `dry-run` and add `LOGIN_FACE_RECORD=<file>` to see every request that would be sent, signed with placeholder keys, with nothing sent.

What that reaches today, in order of how much is proven:

| Step | Command | State |
| --- | --- | --- |
| The server can reach AWS with those permissions | `node rekognition-try.mjs session` with the same variables | Written and tested against the stub. Never run against AWS. Creating a session is not a billed unit on the price list as read; no picture is sent. |
| Two pictures of yours are compared | `node rekognition-try.mjs compare <picture> <picture>` | The same. Sends both pictures. Prints and records the score, not the pictures. |
| The whole chain on a phone: chip read, AWS’s live check, verdict | A trial build with `LOGIN_FACE_LIVENESS=rekognition EXPO_PUBLIC_LOGIN_FACE_LIVENESS=rekognition`, pointed at this server | The Swift wrapper is written and **has never been compiled**. The phone must reach the server, which listens on 127.0.0.1 only, so this also needs the trial’s tunnel or a build on a simulator. Expect compile fixes before a first run. |

The test plan for the last row: you, on your own phone, with your own passport. Read the chip, follow AWS’s prompts, and read the verdict. Then repeat with a second person’s passport and your face (with their consent) for a non-match, and with a photo of your face held to the camera for the live check. `results.jsonl` holds one line per try: time, mode, region, thresholds, outcome, reason, liveness score, similarity score, the chip portrait’s format and timings in milliseconds. It never holds a picture, a name, a session id or a passport field.

## The flow

```
phone                          server (Login.gov; here idp-mock)            AWS
chip read ───────────────────▶ checks the chip, keeps data group 2
                               in memory for this session
GET  …/selfie ───────────────▶ CreateFaceLivenessSession ─────────────────▶ session id
                               AssumeRole, 15 minutes, stream only ───────▶ credentials
     ◀──────────────────────── nonce, capture { kind, session_id, region, credentials }
AWS’s detector streams the
face video ───────────────────────────────────────────────────────────────▶ StartFaceLivenessSession
POST …/selfie ───────────────▶ GetFaceLivenessSessionResults ─────────────▶ status, confidence, reference image
  { liveness: { provider,      CompareFaces(chip portrait, reference) ────▶ similarity
    session_id } }             decides
     ◀──────────────────────── verified, or one refusal code
```

- The portrait is trusted only after the server has checked data group 2’s hash against the chip’s signed security object. In the mock that check is the hash comparison it already had; passive authentication against a country’s certificate is the server draft’s work ([readiness](passport-readiness.md)).
- The app sends no picture on this path and learns no score. It posts the session id it was given; the server uses the id it issued and refuses a different one (`selfie_malformed`). A session is judged once.
- The phone’s own report that the check “finished” is not a verdict. The server reads the result from AWS itself.
- The session id expires three minutes after it is made, so the nonce on this path is valid for 180 seconds and comes with the session. That is the one place the app does not ask for a fresh nonce immediately before the post: a second `GET` would open a second session.

### Outcomes

| What AWS answered | Refusal the app is sent | Screen |
| --- | --- | --- |
| Status `SUCCEEDED`, confidence at or above the liveness threshold, exactly one face in the reference image, similarity at or above the threshold | none: `verified` | Return to your browser |
| Similarity below the threshold | `selfie_no_match` | “The face did not match the passport photo.” |
| Confidence below the liveness threshold | `selfie_not_live` | “The check could not tell this was a live face.” |
| No face, or more than one, in the reference image | `selfie_quality` | “The picture was not clear enough. Find better light.” |
| Session `CREATED`, `IN_PROGRESS`, `FAILED` or `EXPIRED`, or no reference image | `selfie_liveness_unavailable` | “The website could not check that this was a live face.” |
| Throttling, a server error, no network, an answer in an unknown shape, a portrait that cannot be read or converted, or thresholds not set | `selfie_unavailable` | “The website could not compare the picture just now.” |

Three tries, then `429` and the person finishes on the website, as before. “Finish without it” is on every one of these screens.

## What the phone holds

AWS’s liveness check only works through its own client: its FAQ says the Amplify SDK is required. AWS ships it for the web (React), Swift and Android. There is no React Native component.

- iPhone: `expo/modules/login-device/ios/FaceLiveness.swift` presents AWS’s `FaceLivenessDetectorView` (amplify-ui-swift-liveness 1.7.0, Apache-2.0, iOS 15 or later). The package is linked only when `LOGIN_FACE_LIVENESS=rekognition` is set at build time; without it the file compiles to a function that answers “failed” and `faceLivenessSupported` is false. Never compiled.
- Android: not written.
- Browser harness: the live check is acted and says so. AWS’s web component was not added: it would put Amplify and TensorFlow.js in the bundle, and it loads a model from AWS’s CDN.
- With the flag off, which is the default, the app behaves as before: if a server offers a vendor capture it says the check needs the website.

The credentials the phone is handed come from `sts:AssumeRole` on a role whose only permission is `rekognition:StartFaceLivenessSession`, narrowed again by a session policy with that single action, for 900 seconds, the shortest STS allows. With them the phone cannot compare faces, read a result, create a session, or touch anything else in the account. They could start a stream for another session id if one were known; whether AWS supports scoping this action to one session was not confirmed, so the policy uses `Resource: "*"`. No Cognito identity pool is used.

This is the recorded exception to “no vendor SDK and no vendor credential in the app”: a closed-source-dependent client, and the face video going from the phone straight to AWS, for testing only.

## Permissions

The server identity:

```json
{ "Version": "2012-10-17", "Statement": [
  { "Effect": "Allow", "Action": ["rekognition:CreateFaceLivenessSession", "rekognition:GetFaceLivenessSessionResults", "rekognition:CompareFaces"], "Resource": "*" },
  { "Effect": "Allow", "Action": "sts:AssumeRole", "Resource": "arn:aws:iam::<ACCOUNT ID>:role/login-liveness-client" } ] }
```

The role `login-liveness-client`, permissions and then trust:

```json
{ "Version": "2012-10-17", "Statement": [ { "Effect": "Allow", "Action": "rekognition:StartFaceLivenessSession", "Resource": "*" } ] }
```

```json
{ "Version": "2012-10-17", "Statement": [ { "Effect": "Allow", "Principal": { "AWS": "<ARN of the server identity>" }, "Action": "sts:AssumeRole" } ] }
```

AWS’s own prerequisites page suggests `AmazonRekognitionFullAccess` and `AmazonS3FullAccess`. Neither is needed here: no bucket is used and three actions are enough. These policies have not been tried against AWS.

The server reads keys only from the place `LOGIN_FACE_AWS_CREDENTIALS` names (`env`, or `file:<path>`). It reads no profile, no `~/.aws` and no default chain, and refuses to start in live mode if the region, the keys, the role or either threshold is missing.

## The portrait’s format

`CompareFaces` accepts JPEG and PNG, at most 5 MB as bytes, with a face no smaller than 40 by 40 pixels in a 1920 by 1080 image. A passport chip’s portrait is usually JPEG 2000, which Rekognition does not accept. So conversion happens on the server, after the hash check and before the call:

- In the mock, `LOGIN_FACE_JP2_CONVERT=sips` runs macOS’s `sips` on a file in a private temporary folder that is removed straight after. Without it a JPEG 2000 portrait ends in `selfie_unavailable`. This is the only time a picture touches a disk, and it is why the mock is a test arrangement.
- In the Login.gov draft the conversion is a seam the adapter is given, not a library it picks: decoding a hostile JPEG 2000 file is a risk of its own, and the self-hosted service’s confined decoder ([#39](https://github.com/slavingia/gsa/pull/39)) is the pattern to follow.

Conversion re-encodes the portrait once. What that does to the score is unmeasured.

## Thresholds

There are none by default, and nothing passes without both.

- Similarity: `CompareFaces` returns 0 to 100. AWS’s own default cut-off for listing a match is 80. The server asks with a threshold of 0 so that it always gets the score, and applies its own.
- Liveness: 0 to 100. AWS says to choose a threshold by testing on your own traffic, and that `FaceMovementAndLightChallenge` is the more accurate of its two challenges. The server uses that default.

NIST SP 800-63A-4 asks for a false match rate of 1:10,000 or better, a false non-match rate of 1:100 or better, demographic differences within 25 %, and presentation attack detection tested to ISO/IEC 30107-3:2023 ([quoted here](face-match-vendors.md#what-the-standard-asks)). What was found about Rekognition against those: AWS’s FAQ says Face Liveness passed iBeta Level 1 and Level 2 testing under ISO/IEC 30107-3; the edition and the attack accept rate were not on the page. No published false match rate for `CompareFaces` at a given similarity was found, for chip portraits or otherwise. So no threshold here can be said to meet those figures, and this trial does not claim conformance to anything. A real choice needs a labelled test set, which a single person’s trial is not.

## What is kept

- By the server in this repo: the chip portrait in memory until the check passes or the session lapses; the reference image in memory for the length of one request; the results file described above, if one is named. Audit images are not requested (`AuditImagesLimit: 0`) and no S3 bucket is configured, so AWS returns pictures to the server as bytes instead of writing them to storage.
- By AWS: a session’s data becomes unavailable three minutes after the session is made. Beyond that, AWS’s FAQ says Rekognition “may store and use image and video inputs processed by the service solely to provide and maintain the service and, unless you opt out as provided below, to improve and develop the quality of Amazon Rekognition and other Amazon machine-learning/artificial-intelligence technologies”, and that the opt-out is an AWS Organizations AI services opt-out policy. An account for this trial should have that policy set first. How long inputs are held without it was not found.
- Logs: the mock prints the mode and region at start and nothing per check. Requests recorded in a dry run have pictures, the signature and any session token removed.

## What it costs

From AWS’s price list for US East (N. Virginia), published 2026-09-11: a liveness check is $0.015 for the first 500,000 a month ($0.0125 to 3 million, $0.010 after), billed per `StartFaceLivenessSession` call; `CompareFaces` is $0.001 per image call for the first million a month. One try is about $0.016, and three tries at most $0.048. A person’s own trial of a few dozen tries is under a dollar. Any free tier was not counted.

## Where it can run

AWS’s FAQ lists Face Liveness in US East (N. Virginia), US West (Oregon), Europe (Ireland), Asia Pacific (Tokyo, Mumbai, Malaysia, Thailand) and South America (São Paulo). No GovCloud region is listed. “Amazon Rekognition” is on AWS’s FedRAMP services-in-scope page; whether that covers Face Liveness, and at which level in which region, was not confirmed.

## For people who cannot use it

AWS’s stated minimums are a front camera recording colour at 15 frames a second and 480 by 640, a 60 Hz screen of at least 4 inches, and 100 kbps. The default challenge flashes coloured light on the screen; AWS says it shows about two colours a second, within WCAG 2.1’s limit of three, and its start screen carries a photosensitivity warning, which this build leaves on. The other challenge, `FaceMovementChallenge`, has no flashing and, by AWS’s account, lower accuracy; the server does not ask for it. A person who cannot or will not do the check taps “Finish without it” and carries on at the website, where the routes that need no face remain. A face check must never be the only route.

## Questions for Login.gov

1. Whether Rekognition, and Face Liveness in particular, could be used at all: authorisation of the service and region, and procurement.
2. Whether a chip portrait may be sent to a vendor as the reference image, and under what consent wording shown before the camera opens.
3. Whether the phone may hold any vendor credential, however narrow, and stream a face to a vendor directly. The alternative is a vendor whose check takes pictures the server forwards.
4. Records: what is kept of a check (scores, thresholds, the session id), for how long, and how a person asks for deletion. Section 3.1.11 asks for a published retention period and deletion process.
5. Privacy: a privacy impact assessment, the AI opt-out policy as a condition of use, and counsel’s view on state biometric laws. Nothing here is a legal opinion.
6. Thresholds and the evidence for them, including performance across demographic groups, measured on chip portraits.

## Sources, read 2026-12-16

- Face Liveness overview, requirements, prerequisites, programming guide, shared responsibility model and FAQ: `docs.aws.amazon.com/rekognition/latest/dg/` pages `face-liveness`, `face-liveness-requirements`, `face-liveness-prerequisites`, `face-liveness-programming-api`, `face-liveness-shared-responsibility-model`, `face-liveness-faq`
- API reference: `API_CreateFaceLivenessSession`, `API_GetFaceLivenessSessionResults`, `API_CompareFaces` under `docs.aws.amazon.com/rekognition/latest/APIReference/`
- Limits: `docs.aws.amazon.com/rekognition/latest/dg/limits.html`
- Data use and opt-out: `aws.amazon.com/rekognition/faqs/`
- Prices: `pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonRekognition/current/us-east-1/index.json`
- FedRAMP scope: `aws.amazon.com/compliance/services-in-scope/FedRAMP/`
- Clients: `ui.docs.amplify.aws/react/connected-components/liveness`, `ui.docs.amplify.aws/swift/connected-components/liveness`, `github.com/aws-amplify/amplify-ui-swift-liveness` (`Package.swift`, release 1.7.0)
- Signature test vectors: `github.com/awslabs/aws-c-auth`, `tests/aws-signing-test-suite/v4/get-vanilla` and `post-x-www-form-urlencoded`

Not confirmed, and marked so above: the Rekognition JSON protocol’s header names (`X-Amz-Target: RekognitionService.<Operation>`, `application/x-amz-json-1.1`) and the STS `AssumeRole` response layout were written from the SDKs’ long-standing behaviour, not from a page read this week, and have not met AWS. The feedback codes a low-confidence session can carry are not used.
