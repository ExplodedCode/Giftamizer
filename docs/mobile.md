# Mobile apps (iOS and Android)

The apps are the website wrapped with [Capacitor](https://capacitorjs.com). `android/` and `ios/` are the native projects; the app itself is `src/`. Code that only runs inside the app is gated by `isNative` in `src/lib/platform.ts`, so the website and installed PWAs behave as before.

App ID `com.giftamizer.giftamizer`, Apple team `WNRY8387QF`.

## Build

Capacitor 9's CLI needs **Node 24 or newer**.

```sh
npm install
npm run mobile:android   # build, sync, open Android Studio
npm run mobile:ios       # build, sync, open Xcode (macOS only)
```

If your default Node is older: `npx -y -p node@24 node node_modules/@capacitor/cli/bin/capacitor sync`.

The app has no built-in server address. Set `REACT_APP_SUPABASE_URL` and `REACT_APP_SUPABASE_ANON_KEY` before `npm run build` (the web build falls back to `https://api.giftamizer.com`, the app deliberately does not).

| Variable | Purpose |
| --- | --- |
| `REACT_APP_GOOGLE_NATIVE` | `true` uses the native Google sign-in sheet; otherwise Google opens in the system browser |
| `REACT_APP_GOOGLE_WEB_CLIENT_ID` | Google **web** client ID (the one GoTrue is configured with) |
| `REACT_APP_GOOGLE_IOS_CLIENT_ID` | Google iOS client ID (iOS native Google sign-in) |

## Sign-in

- Sessions use PKCE and are stored with `@capacitor/preferences` (native only; the web is unchanged).
- Google: native SDK when `REACT_APP_GOOGLE_NATIVE=true`, else system browser returning through `com.giftamizer.giftamizer://auth/callback`. That URL must be in the backend's `ADDITIONAL_REDIRECT_URLS`.
- Sign in with Apple is shown on iOS only (App Store guideline 4.8). The backend needs the `APPLE_*` variables from `Giftamizer-Supabase/.env.example`.
- Password reset emails link straight to `https://giftamizer.com/recover?token_hash=...`, so the link opens the app through a universal/app link when installed. This needs the backend `mobile` branch's email template.

## Links that open the app

- iOS: `public/.well-known/apple-app-site-association` (paths `/recover*`, `/group-invite/*`, `/signin*`) plus the Associated Domains entitlement.
- Android: intent filters in `AndroidManifest.xml` with `autoVerify`. Verification needs `https://giftamizer.com/.well-known/assetlinks.json` containing the SHA-256 fingerprint of the **release signing key** (and of Play App Signing's key once uploaded to Play). Not added yet.
- Test: `adb shell am start -a android.intent.action.VIEW -d "https://giftamizer.com/group-invite/<id>"`, or `xcrun simctl openurl booted "https://giftamizer.com/signin"`.

## Share to Giftamizer

A link shared from a browser or store app opens the new-item dialog with the link filled in and details fetched.

- Android: `SEND text/plain` intent filter, handled by `@capgo/capacitor-share-target`.
- iOS: the `ShareExtension` target (`ios/App/ShareExtension`) saves the link to the App Group `group.com.giftamizer.giftamizer`; the plugin reads it. The target was added to `project.pbxproj` by hand. **First time on a Mac:** open `ios/App/App.xcodeproj`, check Signing for both `App` and `ShareExtension`, make sure the App Group capability is on for both, and build.

## Push notifications

Every row inserted into `notifications` is also pushed to the person's phones (backend: `0023-device-tokens.sql`, `volumes/functions/push`).

Needed before it works:

1. Android: a Firebase project with the Android app added, `google-services.json` in `android/app/`.
2. Backend: the Firebase service-account JSON in `FCM_SERVICE_ACCOUNT`.
3. iOS: add the iOS app (`com.giftamizer.giftamizer`) in Firebase, put `GoogleService-Info.plist` in `ios/App/App/`, upload the APNs key (Project settings > Cloud Messaging > Apple app configuration), and turn on the Push Notifications and Background Modes (remote notifications) capabilities for the App target in Xcode.

Both platforms use `@capacitor-firebase/messaging`, so the app always has an FCM token and the backend only ever talks to FCM. The plugin is loaded on demand, so the website does not download Firebase. It declares Capacitor 8 support; `cap sync` prints a warning but it works with 9 so far (untested on a device).

On a fresh checkout, run `npm run mobile:sync` before opening Xcode: it creates `ios/App/CapApp-SPM/symlinks/`, which is machine-specific and not committed.

## Releasing

Changes to the web app reach the website immediately. Changes to `android/`, `ios/` or any native plugin need a new store build. Over-the-air updates of the web code inside the app (Capgo) are not set up yet; any updater must refuse a bundle that needs a newer native version than the installed app.
