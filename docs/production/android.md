# Android, on paper

**None of this has been compiled or run.** No Android SDK is installed on the machine this was written on. The Kotlin in `expo/modules/login-device/android` has never been through a compiler. Treat every line as a design to be checked by the first person who builds it.

## What the config produces

From `expo/app.config.ts` and `expo/plugins/with-login-only.js`, applied by `expo prebuild -p android` (not run):

| Item | Value | Note |
| --- | --- | --- |
| Package | `LOGIN_ANDROID_PACKAGE`, default the placeholder | A real release needs GSA’s |
| Permissions | `android.permission.NFC`, `android.permission.CAMERA` | Blocked: microphone, storage, overlay, vibrate |
| Features | `android.hardware.nfc`, `android.hardware.camera`, `android.hardware.camera.front`, all `required="false"` | A phone without NFC can still use a wallet ID, so the listing should not exclude it. The app shows “No chip reader” on such a phone. |
| NFC | Reader mode from `react-native-nfc-manager` (`IsoDep`), started only while the scan screen is reading. No manifest tech filter, so the app does not launch when a card touches the phone. | A tech-discovered intent filter would be wrong here: the read must start from the hand-off. |
| App links | `autoVerify` filters for `https://<domain>/verify/passport_chip` and `/verify/digital_id` | Needs `assetlinks.json` below |
| Backup | `allowBackup="false"` | |
| Server identity | With `LOGIN_PINNED_CA_SPKI` set: `res/xml/network_security_config.xml` with a `pin-set` of the same certificate-authority digests for the one host, cleartext off, and `android:networkSecurityConfig` on the application. Without it: the system store | The build refuses fewer than two pins. The text of the file is tested; it has never been through prebuild or a build. No expiry on the pin set |
| Target SDK | Whatever Expo SDK 58 sets; Play requires a recent target for new apps | `[[CHECK AT BUILD TIME]]` |

`https://<domain>/.well-known/assetlinks.json`, served by Login.gov (fork PR #1 has the endpoint):

```json
[{ "relation": ["delegate_permission/common.handle_all_urls", "delegate_permission/common.get_login_creds"],
   "target": { "namespace": "android_app", "package_name": "<package>", "sha256_cert_fingerprints": ["<Play app signing certificate SHA-256>"] } }]
```

The second relation is what lets Credential Manager make a passkey for the domain.

## What the module does, as written

| Function | Android API | State |
| --- | --- | --- |
| Attestation | Android Keystore key attestation with the server’s challenge; Play Integrity is the server’s alternative | Written. The server draft verifies key attestation chains. |
| Wallet ID | `androidx.credentials` 1.5.0, `GetDigitalCredentialOption` with the server’s request JSON; cancel and no-credential mapped to the app’s two wallet errors | Written |
| Passkey | `CreatePublicKeyCredentialRequest` with the server’s options | Written: `createPasskeyJson` and `getPasskeyJson` carry WebAuthn JSON to Credential Manager, and `src/login/android-passkey.ts` writes and reads it. Compiled in CI and tested with made-up answers; **never run on a phone**. The server has to serve `assetlinks.json` with `get_login_creds` and accept the app’s `android:apk-key-hash:` origin. |
| Camera, text and face | CameraX with ML Kit text recognition and face detection, frames in memory | **Not written.** Without it the app goes straight to typing the three fields and has no face step: `cameras` is false on Android, so a server asking for a face picture is answered with “finish on the website”. |
| Chip read | The shared TypeScript reader over `IsoDep` | The same code as iPhone; never run on an Android phone |

Gradle additions the unwritten parts would need: `androidx.camera:camera-camera2`, `camera-lifecycle`, `camera-view`; `com.google.mlkit:text-recognition`; `com.google.mlkit:face-detection`. Versions not chosen. The JPEG 2000 portrait is never decoded by the app, so no decoder is needed on the phone.

The concept’s Bluetooth module is excluded from production builds on both platforms by `expo/react-native.config.js`. That worked for the iPhone build; for Android it is untested.

## Before a first Android build

1. Install the SDK and run `expo prebuild -p android` with the production variables; read the generated manifest against the table above.
2. Compile the module; expect errors.
3. Write the camera view, or ship Android without that step. Try the passkey functions on a phone.
4. Register the package with Play Integrity or send the server the attestation root set it should trust. `[[GOOGLE PLAY CONSOLE OWNER AT GSA]]`
5. Google Wallet’s ID pass as a verifier needs Google’s onboarding. `[[GOOGLE]]`
