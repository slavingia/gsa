# App Clips for the hand-offs

Not built. No App Clip was compiled, uploaded or invoked on a device for this concept. The prototype draws stand-ins in a browser. This page records what Apple’s documentation says, what it leaves open, and the configuration a real build would start from. Nothing here says Apple, Google, Login.gov or an agency has agreed to any of it.

Read December 19, 2026.

## Why

A benefit can need facts from three agencies. Asking a person to install the Login app and three agency apps first is real friction. The same link should open the full app when it is installed and a small part of it when it is not.

## What Apple’s pages say

From [Choosing the right functionality for your App Clip](https://developer.apple.com/documentation/appclip/choosing-the-right-functionality-for-your-app-clip), [Configuring App Clip experiences](https://developer.apple.com/documentation/appclip/configuring-the-launch-experience-of-your-app-clip), [Responding to invocations](https://developer.apple.com/documentation/appclip/responding-to-invocations), [Sharing data between your App Clip and your full app](https://developer.apple.com/documentation/appclip/sharing-data-between-your-app-clip-and-your-full-app) and [Associating your App Clip with your website](https://developer.apple.com/documentation/appclip/associating-your-app-clip-with-your-website).

| Question | What the page says | Effect on this design |
| --- | --- | --- |
| How is a clip opened? | A QR code, an NFC tag, an App Clip Code, a Smart App Banner, a link in Messages, and “a link to an App Clip in another app (requires iOS 17 or later)”. | A poster’s QR code can open the Login clip. The Login app can open an agency clip with a link, on iOS 17 and later. |
| Which kind of experience? | The table gives “Another app that uses Link or open” as Yes for a default experience and No for an advanced one. URL parameters: Yes for a default experience with an associated website. | Hand-off links use the default experience with an associated website. |
| Full app installed? | “The full app replaces the App Clip. Every invocation from that moment on launches the full app.” | One link shape for both. The full app must handle every link the clip does. |
| Size | 10 MB for iOS 15 and earlier and 15 MB for iOS 16. The table’s next row reads “iOS 27.3 and later, 25 MB” as served on the day it was read. Up to 100 MB from iOS 17 only for clips with no physical invocation. | A poster is a physical invocation, so the Login clip is held to the small limit. The proof code would have to fit. Not measured. |
| Custom URL schemes | Listed under functionality to reserve for the full app. | Returns are `https` links, never `login://`. |
| Sharing data | “App Clips can’t share data with any other app except its corresponding full app.” | A clip cannot hand facts to another vendor’s app through a shared container. The return travels in a link, which the pages do not address. See below. |
| Keychain | Works in a clip. From iOS 15.4 what the clip stores is available to its full app. The clip cannot read what the full app stored. | A Login clip can hold proofs for the visit and pass them to the full app once installed. It cannot be relied on to keep them. |
| Sign-in | “To connect to an authentication provider, they may initialize an ASWebAuthenticationSession.” | An agency clip can sign the person in. That is a system sign-in sheet, which this repo’s screens do not draw. |
| Background work | “App Clips can’t perform background activity.” | Each hand-off finishes while the clip is on screen. |
| Tracking | No `identifierForVendor`, no tracking authorization. | Nothing here depends on either. |

## Not confirmed

- Whether a clip may open another app’s universal link, which is how an agency clip would return to Login. The pages neither allow nor forbid it.
- Whether a link opened from one clip can open another clip, when neither full app is installed. The page says “another app”.
- Whether the fragment of a universal link reaches the app. If not, the return moves to the query and would reach the host’s server when no app takes it.
- How long the system keeps a clip and its data. The pages read do not give a period.
- Face ID in a clip. LocalAuthentication is not in the list of frameworks without function, and nothing states it works.
- Whether App Review would accept a clip whose job is to answer another app.

Until those are answered on a device, “Ask through your Login.gov sign-in instead” stays on every row of the checklist.

## Android

[Google Play Instant](https://developer.android.com/topic/google-play-instant) carries this notice: “Google Play Instant will no longer be available. Starting December 2025, Instant Apps cannot be published through Google Play, and all Google Play services Instant APIs will no longer work.” Google points developers to the regular app and deep links. So Android has no equivalent. There the links open the full app through Android App Links when installed, and otherwise the web page, which offers the Login.gov sign-in route.

## What a Login clip can hold

It can read a `need=` link, show the checklist, run the hand-offs, verify what returns and show one code. Keeping proofs for next time, Activity, notifications and the rest of the wallet need the full app.

## Configuration a build would start from

None of this was compiled. Team and bundle identifiers are placeholders.

Entitlements on both the app target and the clip target:

```xml
<key>com.apple.developer.associated-domains</key>
<array>
  <string>applinks:[[LOGIN HOST]]</string>
  <string>appclips:[[LOGIN HOST]]</string>
</array>
```

The clip target also carries `com.apple.developer.parent-application-identifiers`, which Xcode adds. Apple says not to include a path, a wildcard or a trailing slash in an `appclips:` entry.

`https://[[LOGIN HOST]]/.well-known/apple-app-site-association`:

```json
{
  "applinks": { "details": [{ "appIDs": ["[[TEAM ID]].[[LOGIN BUNDLE ID]]"], "components": [{ "/": "/need*" }, { "/": "/back*" }] }] },
  "appclips": { "apps": ["[[TEAM ID]].[[LOGIN BUNDLE ID]].Clip"] }
}
```

An agency does the same on its own host for its request path. In App Store Connect each app needs a default App Clip experience whose link is on the associated website. Apple notes that default and demo links can be tested only after the app and clip pass review and are in the App Store.

In an Expo project the clip is a second native target. Expo has no built-in App Clip target, so this would be a config plugin or a hand-kept Xcode target. Neither was written.

## Unbuilt and untested

- No clip target, no entitlements file and no association file exist in this repo.
- No clip was compiled, measured against the size limit, uploaded or invoked.
- No hand-off between two installed apps, or an app and a clip, has run on a device. The prototype moves the request and return through one web app’s memory.
- The return from a clip to another vendor’s app is the open question the whole clip route rests on.
