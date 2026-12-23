# Who compares the face: options for Login.gov to choose from

The app sends one face picture and the chip’s own portrait to Login.gov’s server ([the contract](login-gov-changes.md#the-face-picture)). The server compares them and decides whether the face was live. This page sets out what was read about the services that could do that, on 2026-12-15, from each vendor’s own pages. It does not choose one. No account was opened, no call was made to any of them, and no credential for any of them exists in this repo.

## What the standard asks

NIST SP 800-63A-4, section 3.1.11, as read:

- For 1:1 comparison: “False match rate: 1:10,000 or better” and “False non-match rate: 1:100 or better”.
- “Biometric verification technologies SHALL provide performance for applicants of different demographic types that is no more than 25 % worse than the performance for the overall population.”
- “When collecting and comparing biometric characteristics remotely, the CSP SHALL implement presentation attack detection (PAD) capabilities that meet the impostor attack presentation accept rate (IAPAR) performance metric of <0.07 … All biometric presentation attack detection tests SHALL be conformant to ISO/IEC 30107-3:2023.”
- “CSPs SHALL obtain explicit informed consent to collect and use biometrics from all applicants”, keep a record of it, and “have a documented and publicly available deletion process and default retention period for all biometric information.”
- Algorithms are to be “periodically tested by independent entities” and the results made public.

The same document’s section on digital injection adds that providers “SHALL implement technical controls to increase confidence that digital media is being produced by a genuine sensor”, “SHOULD authenticate capture sensors or implement device attestation”, and, for attended sessions, introduce random cues “by requesting user movements”. The app’s attestation header and its head-turn prompts are of that kind. They add friction for an attacker. They are not presentation attack detection, and nothing here claims they are.

## The candidates

| | What it offers | What it needs inside the app | Government authorisation, as read |
| --- | --- | --- | --- |
| The vendors Login.gov already uses | identity-idp’s defaults send selfie checks to LexisNexis (`doc_auth_selfie_vendor_lexis_nexis_percent: 100` in `config/application.yml.default`), with Socure, Incode and a second LexisNexis product present behind percentages set to 0. The server posts the document images and the selfie together and reads back a status (`DocAuth::SelfieConcern`). | Today the website’s capture uses the vendor’s web SDK, and the image form refuses a selfie whose metadata does not say that SDK produced it. A native capture would need the vendor’s agreement on what metadata it accepts, or its native SDK. | Already under contract and already authorised for this use by Login.gov. Whether any of them accepts a chip portrait as the reference image, in place of a photographed document, was not found in the public source and is a question for the vendor. |
| Amazon Rekognition | `CompareFaces` takes two images and returns a similarity score. Face Liveness returns “a confidence score (between 0–100)”, a reference image “that can be used for face match”, and up to four audit images. | `CompareFaces` needs nothing in the app: the server sends two images. Face Liveness requires the vendor’s client: its guide says “you must set up the AWS Amplify SDK to use the FaceLivenessDetector Amplify component”, offered for “React, Swift (iOS), and Android”. No React Native component is listed. | “Amazon Rekognition” is listed on AWS’s FedRAMP services-in-scope page. Whether Face Liveness is available in the regions that authorisation covers was not confirmed. |
| Azure Face | Liveness, and liveness with verification against a reference image, in passive and passive-active modes. Microsoft’s page says the liveness API “achieved a 0% penetration rate in iBeta Level 1 and Level 2 Presentation Attack Detection (PAD) tests … conformant to the ISO/IEC 30107-3 PAD international standard”. | Its own SDK: “Embed the Vision Face SDK (iOS, Android, or Web) in your frontend application.” A Microsoft-hosted page is offered as an alternative to embedding. | Face verification is Limited Access: customers “are required to register for access by submitting a registration form”, and access “is subject to Microsoft’s sole discretion”. Azure’s FedRAMP audit-scope page lists Azure AI Computer Vision; a row for Face by name was not found in the read. |
| A service Login.gov runs itself | An open-source model behind Login.gov’s own endpoint. A separate piece of work is drafting one. | Nothing: the server sends two images. | None of its own. Section 3.1.11’s independent testing and published results would fall to Login.gov. |

What was not checked: prices, accuracy figures beyond the lines quoted, each vendor’s data retention, and anything behind a login. For Amazon Rekognition, prices, regions and retention were read on 2026-12-16 and are in [face-match-rekognition.md](face-match-rekognition.md).

## The seam in the app

The app does not embed any vendor’s SDK. What it has instead:

- One camera, in the `login-device` module (`CaptureView.swift`), used for the photo page and the face. Frames stay in memory.
- A `liveness` object in the request with a `provider` name and that provider’s evidence. The default provider, `head-turn-v1` (`expo/src/login/liveness.ts`), is the on-device prompt described in the contract.
- The server picks what it trusts by provider name.

Adopting a vendor’s liveness would mean:

| Vendor liveness | Added to the app | Change to the contract |
| --- | --- | --- |
| Rekognition Face Liveness | The Amplify FaceLivenessDetector for Swift and for Android, wrapped in the `login-device` module, and the Amplify libraries it depends on. The server creates the session and hands the app a session id and short-lived credentials scoped to it. | `GET` returns the session; the app posts `{"provider": "aws_face_liveness", "session_id": "…"}` in place of a picture, and the server fetches the result. Built for testing behind a flag: [face-match-rekognition.md](face-match-rekognition.md). |
| Azure Face liveness | The Vision Face SDK for iOS and Android, which Microsoft distributes to approved customers, wrapped the same way. The server creates the session and hands the app a session token. | The same shape with `"provider": "azure-face-liveness"`. |
| An existing Login.gov vendor’s native SDK | That SDK, wrapped the same way. | Whatever the vendor’s server call needs; likely the existing image upload. |

Each adds a closed binary to an app that is otherwise built from readable source, and each makes the vendor a recipient of the face picture directly from the phone. The current design sends the picture only to Login.gov.

## Questions only Login.gov can answer

1. Which vendor, and whether a chip portrait is an acceptable reference image under its contract.
2. What consent wording the person sees before the camera opens, and where the record of it is kept.
3. How long the face picture and the chip portrait are kept, by Login.gov and by the vendor, and how a person asks for deletion.
4. Whether biometric privacy laws in particular states apply to a federal service collecting a face picture this way. That is a question for counsel; nothing here is a legal opinion.
5. Whether a chip read plus a matched face is accepted for `urn:acr.login.gov:verified-facial-match-required`.
