# Alerts: what only the owner can do

Nothing here has been done. Each line is needed before one alert reaches one phone. See [alerts.md](alerts.md). Once you have the Apple and Google keys, [aws-push](aws-push/README.md) sets up the sending.

## Apple

1. In the developer account, turn on **Push Notifications** for the app's identifier (the bundle ID in `LOGIN_BUNDLE_ID`).
2. Create an **APNs authentication key** (.p8). Note the Key ID and Team ID. One key serves development and production. Keep it in the server's secret store, never in this repository.
3. Regenerate the provisioning profiles so they carry the `aps-environment` entitlement.
4. Build with `LOGIN_PUSH=1 EXPO_PUBLIC_LOGIN_PUSH=1`. Without both the plugin removes the entitlement and the app shows no alert screens.
5. Decide who sends: the server needs the key, the Key ID, the Team ID and the bundle ID as the topic. `idp-mock/push.mjs` (`apnsSigned`) shows the request.
6. Development builds get sandbox tokens. The app reports `development` for a debug build and `production` otherwise; a release build signed with a development profile would be reported wrong. Test with TestFlight.

## Google

1. Create a Firebase project and add the Android app with the package in `LOGIN_ANDROID_PACKAGE`.
2. Download `google-services.json` and build with `LOGIN_GOOGLE_SERVICES=/path/to/google-services.json`. It holds no secret but names the project; keep it out of the public repository.
3. Create a service account with the Firebase Cloud Messaging API role for the server. Its key is a secret.
4. Supply a notification icon: a 96×96 white-on-transparent PNG, passed as `icon` to the `expo-notifications` plugin in `app.config.ts`. Without it Android shows a blank square.

## Store forms

1. **App Store privacy labels:** the push token is a Device ID, linked to the person, used for App Functionality, not for tracking. The label already has Device ID for the attestation key; add the token to its description. `privacy-answers.md` has the wording.
2. **Google Play Data safety:** Device or other IDs, collected, not shared, required for a feature the person turns on.
3. **Review notes:** `review-notes.md` has a paragraph. The reviewer needs a test account and a way to cause a sign-in.
4. **Privacy policy:** section 4b of the outline.
5. Face ID: the usage string is in `app.config.ts`. Confirm the wording.

## On real phones, before release

- iPhone and Android: turn on, receive each kind, tap from the lock screen, from the banner and from a cold start, and land on account activity after the phone's check.
- Decline, then allow in Settings and return.
- Reinstall, and restore from a backup, to see the token rotate.
- Sign out and confirm no alert arrives.
- VoiceOver and TalkBack on both screens; the largest text size.
- An Android phone with no screen lock, to decide whether opening straight to the list is acceptable.

## Decisions

- Whether **Show details** ships at all.
- Whether sign-in approval ([PR #56](https://github.com/slavingia/gsa/pull/56)) joins the first launch, which means bringing it into the production app first.
- Who operates the sender. Nothing here implies Login.gov would.
