# A self-hosted face match

A small service, by Sahil Lavingia, that answers one question for an identity provider's own server: is the face in this
selfie the face in this passport's chip portrait? It is part of a personal design concept. Nobody at GSA, Login.gov, NIST
or any vendor has seen it, asked for it, evaluated it or agreed to it.

**It does not make a face match trustworthy by existing.** The code that ran here compares pictures with a test double
that is not a face model. No real face model has been run in this repository, no accuracy has been measured, and nothing
here claims to meet NIST SP 800-63A-4 or any identity assurance level. [What ran and what never ran](#what-ran-and-what-never-ran)
says exactly how far it goes, and [What an agency would have to do](#what-an-agency-would-have-to-do) says what is missing.

## The contract

One endpoint does the work. The caller is the identity provider's server, never a phone or a browser.

```
POST /v1/compare
Authorization: Bearer <key>
Content-Type: application/json

{
  "reference": { "data": "<base64 of the chip portrait: JPEG 2000 (.jp2 or a bare codestream) or JPEG>" },
  "probe":     { "data": "<base64 of the selfie: JPEG or JPEG 2000>" }
}
```

```
200
{
  "match": true,
  "score": 0.978367,
  "threshold": 0.9,
  "threshold_evidence": "the name of the evaluation that set the threshold",
  "model": "sface",
  "model_version": "sface-<16 hex of the file's SHA-256>+yunet-<16 hex>+opencv-<version>",
  "reference_face_found": true,
  "probe_face_found": true,
  "quality": {
    "reference": { "format": "jpeg2000", "width": 480, "height": 640, "face_share": 0.41, "detector_confidence": 0.93 },
    "probe":     { "format": "jpeg",     "width": 1080, "height": 1440, "face_share": 0.33, "detector_confidence": 0.97 }
  },
  "milliseconds": 180
}
```

- `score` is the model's similarity, higher meaning more alike. Its range belongs to the model, so a score from one
  model or version means nothing against another's threshold.
- `match` is `score >= threshold`. When either picture has no face, `score` is `null` and `match` is `false`.
- `face_share` is the face box's share of the picture the model saw. `detector_confidence` is the detector's own number,
  or `null` when the model gives none.
- The base64 is strict: no line breaks, no `data:` prefix.

Every refusal is `{ "error": "<code>" }` with one fixed status:

| Code | Status | When |
| --- | --- | --- |
| `malformed` | 400 | Not JSON, an image missing, or base64 that does not decode |
| `unauthorized` | 401 | No key, a wrong key, or no `Bearer` scheme |
| `not_found` | 404 | Any other path |
| `method_not_allowed` | 405 | Any method but `GET /healthz` and `POST /v1/compare` |
| `length_required` | 411 | No usable `Content-Length` |
| `request_too_large` | 413 | The declared body is over the limit; the body is not read |
| `image_too_large` | 413 | One image is over its byte limit |
| `unsupported_media_type` | 415 | The body is not `application/json` |
| `unsupported_image` | 422 | Not a JPEG or JPEG 2000 |
| `image_dimensions` | 422 | A side under 96 or over 4,096 pixels, or more than 8 million pixels |
| `image_undecodable` | 422 | The decoder gave up |
| `decode_timeout` | 422 | The decoder ran past its time |
| `busy` | 429 | Both comparison slots are taken; send it again |
| `internal` | 500 | Anything else; nothing about the request is logged |
| `not_configured` | 503 | No threshold, or no named evaluation behind it |

`GET /healthz` needs no key and answers `{ "ok": true, "ready": <bool>, "model": "...", "model_version": "..." }`.
`ready` is false while comparisons are refused as `not_configured`.

What the service deliberately does not answer: whether the selfie is of a live person
([liveness](#liveness-is-not-covered)), whether the reference portrait is genuine (the caller checks the chip's signed
hash before sending it), or who anyone is. It has no enrolment, no gallery and no one-to-many search.

## Running it

```
cd facematch
uv run --with "pillow>=12.3" python -m unittest discover -s tests -t .
```

The service itself, with the one model adapter written so far:

```
uv run --extra sface python -m facematch
```

| Setting | Meaning |
| --- | --- |
| `FACEMATCH_KEY` or `FACEMATCH_KEY_FILE` | The shared key, at least 32 characters. The service will not start without one |
| `FACEMATCH_MODEL` | `sface`. There is no default |
| `FACEMATCH_MODEL_PATH`, `FACEMATCH_DETECTOR_PATH` | The model files, which are not in this repository |
| `FACEMATCH_THRESHOLD` | The score at or above which two faces match. There is no default |
| `FACEMATCH_THRESHOLD_EVIDENCE` | The name of the evaluation that produced that threshold. Required with it, and returned in every answer |
| `FACEMATCH_HOST`, `FACEMATCH_PORT` | `127.0.0.1` and `8795` unless set |
| `FACEMATCH_MAX_BODY_BYTES`, `FACEMATCH_MAX_IMAGE_BYTES`, `FACEMATCH_MIN_SIDE`, `FACEMATCH_MAX_SIDE`, `FACEMATCH_MAX_PIXELS`, `FACEMATCH_DECODE_SECONDS`, `FACEMATCH_MODEL_SIDE` | The limits: 12 MB, 4 MB, 96, 4,096, 8,000,000, 5 and 640 unless set |

It listens on this machine only. To put it on a network, give it an address and put it behind mutual TLS at a proxy or a
service mesh: the service speaks plain HTTP and checks only the shared key.

The `Dockerfile` builds an image that expects the two model files mounted at `/models`. It has been written and not
built.

## How it is made

- **Standard library for the server, Pillow for decoding, nothing else.** The repository's other services have no
  dependencies, and this one has as few as it can: a face comparison needs an image decoder, and a model needs its own
  runtime, which is an optional extra. FastAPI would add a server, a validation library and their dependencies to
  something with one route.
- **The decoder runs in a child process.** The pictures come from a phone, so they are attacker-supplied. The parent
  checks the size and the first bytes, then starts `decode.py` in Python's isolated mode with an empty environment. The
  child caps its own CPU seconds, may not write a file of any size, opens only JPEG and JPEG 2000, checks the
  dimensions from the header before decoding, and hands back raw pixels. The parent kills it at the time limit. The
  parent never parses an image.
- **Nothing is kept.** No file is written, no picture, score or key is logged. The log line is the method, the path, the
  status and the error code.
- **No threshold is built in.** A number in the code would read as a validated operating point, and there is none. The
  service refuses comparisons until an operator sets a threshold and names the evaluation it came from.
- **The model is pluggable** (`facematch/models/`): `find(picture)` returns a face or nothing, `score(a, b)` compares
  two. `fixture` is a test double that compares an 8 by 8 grid of brightness. It exists so the tests can run without a
  model, it reports itself as `not-a-face-model`, and it loads only with `FACEMATCH_ALLOW_FIXTURE=1`.

## Which models could be used

A government deployment cannot ship weights that are licensed for research only. The code's licence and the weights'
licence are separate, and so is the question of what the weights were trained on. Read on 2026-12-15:

| Candidate | Code | Pretrained weights | Usable here |
| --- | --- | --- | --- |
| InsightFace (`buffalo_l` and the rest of its model zoo) | MIT | "for non-commercial research purposes only", whether downloaded automatically or by hand; its README sends licensing questions for `buffalo_l` to the project | No, without a licence from the project |
| AdaFace | MIT | "free to use for non-commercial research"; commercial use needs a licence from Michigan State University | No, without that licence |
| DeepFace | MIT | It is a wrapper. Each model it loads keeps its own terms: its ArcFace and `Buffalo_L` come from InsightFace-derived weights, and its README points to a separate licence for VGG-Face, Facenet and the others. `Facenet512` and VGG-Face were not checked here | Only model by model; choosing DeepFace settles nothing |
| SFace with the YuNet detector (OpenCV Zoo) | Apache 2.0 and MIT | The model folders carry Apache 2.0 (SFace) and MIT (YuNet) licence files | Yes by licence. What SFace was trained on was not established from its repository, and a licence on the file does not settle that |
| dlib `dlib_face_recognition_resnet_model_v1` | Boost | Its author says he has "released them into the public domain" | Unclear. About half its training images came from the VGG and FaceScrub datasets, which have their own terms. A question for counsel |

So `sface` is the one adapter written. It follows OpenCV's documented `FaceDetectorYN` and `FaceRecognizerSF` calls and
has never run: see below. Being licensed for use says nothing about being accurate enough.

## Accuracy is the open risk

NIST SP 800-63A-4, section 3.11, sets requirements for a credential service provider that uses biometrics in identity
proofing. Among them, quoted:

- "CSPs SHALL meet the following performance thresholds if one-to-one (1:1) comparison algorithms are used for
  verification against a claimed identity: False match rate: 1:10,000 or better. False non-match rate: 1:100 or better."
- Performance for each demographic group "that is no more than 25 % worse than the performance for the overall
  population", with "a fixed threshold", across "sex, age, and skin tone when these factors affect biometric
  performance".
- Algorithms "periodically tested by independent entities", tests "conformant to ISO/IEC 19795-1:2021 and ISO/IEC
  19795-10:2024", an assessment "in conditions that are substantially similar to the operational environment and user
  base", and results made "publicly available".
- Explicit informed consent, a stored record of it, and a published deletion process and retention period for biometric
  data.

None of that has been shown for any model named above, by this repository or, as far as was found, by anyone:

- NIST's FRTE 1:1 results page lists a developer named InsightFace AI. Whether what it submitted is the same as the
  open `buffalo_l` weights was not established. The page has no entry for dlib, SFace, OpenCV or DeepFace.
- OpenCV Zoo reports 0.9940 for SFace on its own evaluation tool. That is an academic benchmark figure. It is not a
  false match rate at a threshold, it says nothing about chip portraits against phone selfies, and it says nothing
  about groups of people.
- A passport portrait can be ten years old, is small, and was compressed hard to fit on a chip. A selfie is a
  different camera, angle and light. A model's published numbers do not carry over to that pair.

## What an agency would have to do

1. Settle the weights' licence and training-data provenance with counsel.
2. Evaluate the exact model files on pictures like the real ones: chip portraits against phone selfies, from people who
   agreed to it, enough of them, across sex, age and skin tone. To show a false match rate of 1 in 10,000 takes far
   more than 10,000 impostor comparisons.
3. Choose one fixed threshold from that evaluation, and record which evaluation in `FACEMATCH_THRESHOLD_EVIDENCE`.
4. Have an independent laboratory test it to the ISO standards the guideline names, and publish the results.
5. Re-evaluate whenever a model file changes. `model_version` carries the files' digests so that a caller can refuse a
   score from a version it has not approved.
6. Add presentation attack detection and injection protection, which this service does not have.
7. Offer another way for the people it fails.

`python -m facematch.evaluate <folder> --threshold <t>` computes the two rates from a folder the operator supplies. No
pictures are included. The folder holds one directory per person with `reference.*` and one or more `probe*.*`, and
optionally `groups.csv` (`identity,group`) to report each group against the same threshold. It also prints the smallest
false match rate the set is able to show, and gives no threshold for a target the set is too small for. It is a
convenience for a first look. It is not a test conformant to the ISO standards above.

## Liveness is not covered

A face matcher compares two pictures. It cannot tell a person from a photo of that person held to the camera, a
replayed video, a mask, or a generated image injected in place of the camera. SP 800-63A-4 section 3.11 requires, for
remote collection, presentation attack detection meeting an "impostor attack presentation accept rate (IAPAR)
performance metric of <0.07", tested to ISO/IEC 30107-3:2023. Section 3.14 covers injected and forged media and says "a
biometric comparison performed with a captured sample does not prevent these attacks."

Open-source options exist. Silent-Face-Anti-Spoofing is Apache 2.0, for one. No independent test of any of them to ISO/IEC
30107-3 was found, research on such models reports that they fail on kinds of attack they were not trained on, and a
passive check on one still image does nothing against injection. The service has no liveness field so that no caller
mistakes its answer for one.

## JPEG 2000

A chip portrait is JPEG 2000 or JPEG. Pillow reads JPEG 2000 through OpenJPEG, which its wheels bundle (Pillow 13.0.0
with OpenJPEG 2.5.4 ran the tests here). OpenCV builds and `imagecodecs` can read it too. One decoder is enough, and
Pillow is the smallest.

JPEG 2000 decoders have a long record of memory-safety bugs, and it has not ended. Two advisories from this year concern
Pillow's own JPEG 2000 path: GHSA-78g4-xqwv-q3g8, a heap buffer overflow in the OpenJPEG that Pillow's wheels bundle, and
CVE-2026-59204, memory exhaustion in tiled JPEG 2000 decoding, fixed in Pillow 12.3.0. That is why `pyproject.toml`
asks for 12.3 or later, and why the decoder is treated as the part most likely to be attacked:

- Byte, side and pixel limits are checked before decoding.
- Decoding happens in a short-lived child process with a CPU limit, a time limit and no ability to write a file.
- The parent receives raw pixels of a size it checks.

That confines a decoder crash. It is not a sandbox against code execution: the child runs as the same user with the same
network access. A deployment should add one (a container with no network and a read-only file system, seccomp, or a
separate unprivileged account) and keep Pillow patched.

## What ran and what never ran

- **Ran here:** the 53 tests that need no model. They cover decoding JPEG, JP2 and a bare codestream, every limit and
  refusal, the API contract, the key check, the log's contents, starting without a key, a model, a threshold or its
  evidence, the evaluation harness, and whole comparisons through a running server with the test double. The service
  was also started and sent requests with `curl`.
- **Never run:** the `sface` adapter. OpenCV and the model files were not downloaded, for lack of disk space. Its two
  tests are skipped with that reason. To run them:

  ```
  FACEMATCH_MODEL_PATH=face_recognition_sface_2021dec.onnx \
  FACEMATCH_DETECTOR_PATH=face_detection_yunet_2023mar.onnx \
  FACEMATCH_TEST_PHOTOS=<a folder with reference.jpg, same.jpg and other.jpg> \
  uv run --extra sface python -m unittest tests.test_sface
  ```
- **Never built:** the `Dockerfile`.
- **Never measured:** any accuracy, of anything.
- **Faces:** the tests draw three invented faces with ellipses. No photograph of a person is in the repository.

## Sources

Read on 2026-12-15.

- NIST SP 800-63A-4, sections 3.11 and 3.14: https://pages.nist.gov/800-63-4/sp800-63a/ial-general/
- NIST FRTE 1:1 results: https://pages.nist.gov/frvt/html/frvt11.html
- InsightFace licence: https://github.com/deepinsight/insightface#license and its `python-package/README.md`
- AdaFace licence: https://github.com/mk-minchul/AdaFace/blob/master/LICENSE
- DeepFace licence section: https://github.com/serengil/deepface#licence
- OpenCV Zoo, SFace and YuNet: https://github.com/opencv/opencv_zoo/tree/main/models/face_recognition_sface and
  https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet
- dlib models: https://github.com/davisking/dlib-models
- Silent-Face-Anti-Spoofing licence: https://github.com/minivision-ai/Silent-Face-Anti-Spoofing/blob/master/LICENSE
- Pillow advisories, from search results and not read in full: https://osv.dev/GHSA-78g4-xqwv-q3g8 and
  https://osv.dev/GHSA-vjc4-5qp5-m44j
