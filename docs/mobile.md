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

These make a production build. For local testing, use `mobile:sync:dev`, `mobile:android:dev` or `mobile:ios:dev` instead. They build in development mode, which keeps dev-only tools such as the Switch User button. That build includes `REACT_APP_SUPABASE_SERVICE_ROLE_KEY` if it's set, so never ship it or publish it as an over-the-air update.

If your default Node is older: `npx -y -p node@24 node node_modules/@capacitor/cli/bin/capacitor sync`.

The app has no built-in server address. Set `REACT_APP_SUPABASE_URL` and `REACT_APP_SUPABASE_ANON_KEY` before `npm run build` (the web build falls back to `https://api.giftamizer.com`, the app deliberately does not).

`capacitor.config.ts` reads the same `.env`. When the URL is `http://` (a local backend such as `http://192.168.1.30:8000`) it allows Android cleartext and serves the app from `http://localhost` instead of `https://localhost`. With the app on HTTPS, the WebView blocks `http://` images even when mixed content is allowed. Re-run `cap sync` after changing the URL. Release builds use `https://` and keep the defaults.

Switching scheme changes the app's origin, so data saved in the WebView itself (localStorage, IndexedDB) starts empty. Sign-in survives because it's stored with `@capacitor/preferences`.

Android 17 and later also need the **local network** permission to reach a LAN address. Without it, every request fails with `net::ERR_LOCAL_NETWORK_PERMISSION_MISSING` ("Failed to fetch"). Debug builds declare it (`android/app/src/debug/AndroidManifest.xml`) and ask for it on launch. Release builds don't need it.

| Variable | Purpose |
| --- | --- |
| `REACT_APP_GOOGLE_NATIVE` | `true` uses the native Google sign-in sheet; otherwise Google opens in the system browser |
| `REACT_APP_GOOGLE_WEB_CLIENT_ID` | Google **web** client ID (the one GoTrue is configured with) |
| `REACT_APP_GOOGLE_IOS_CLIENT_ID` | Google iOS client ID (iOS native Google sign-in) |

## Status bar and screen edges

The app draws edge to edge, and the page pads itself. That way the landing page's see-through header shows under the status bar.

- **Android:** the SystemBars plugin (`insetsHandling: 'css'` in `capacitor.config.ts`) measures the real status bar, gesture bar and cutout sizes natively. It writes them to the page as `--safe-area-inset-*` whenever they change (rotation, keyboard). `index.css` turns these into `--sat` / `--sab` / `--sal` / `--sar`.
- **iOS and the web:** the same variables come from `env(safe-area-inset-*)`, and they're 0 on a plain website.
- **Using them:** anything fixed to an edge pads by them. For example, a top header uses `pt-[var(--sat)]`.

## Sign-in

- Sessions use PKCE and are stored with `@capacitor/preferences` (native only; the web is unchanged).
- Google: native SDK when `REACT_APP_GOOGLE_NATIVE=true`, else system browser returning through `com.giftamizer.giftamizer://auth/callback`. That URL must be in the backend's `ADDITIONAL_REDIRECT_URLS`.
  - Native sign-in needs OAuth clients in the Google Cloud project that owns the web client (`giftamizer`): one **iOS** client (bundle ID + team), and one **Android** client per signing key, each with package `com.giftamizer.giftamizer` and that key's SHA-1: the Play App Signing key (store installs; Play Console > App signing) and the upload key (sideloaded builds). Android signs in with the web client ID as the audience, so the backend needs no change for it.
  - iOS: set `REACT_APP_GOOGLE_IOS_CLIENT_ID`, and keep the reversed client ID (`com.googleusercontent.apps.<id>`) as a URL scheme in `Info.plist`. Add the iOS client ID to the backend's `GOOGLE_CLIENT_ID`, comma-separated after the web client.
- Sign in with Apple is shown on iOS only (App Store guideline 4.8). The backend needs the `APPLE_*` variables from `Giftamizer-Supabase/.env.example`.
  - The plugin is initialised with `useProperTokenExchange: true` so Apple's one-time authorization code comes back with the sign-in. `signInWithApple` sends it to the backend's `apple-link` function, which keeps the refresh token. Deleting the account (My Account > Danger Zone) makes the backend revoke that token with Apple, as App Store guideline 5.1.1(v) requires. Linking is best effort: a failure is logged and never blocks sign-in.
  - Apple's token endpoint only accepts a key created with **Sign in with Apple** enabled for the app's App ID. The APNs push key (`Giftamizer Push`) is a different key and gets `invalid_client`. The backend README has the details.
  - Apple's identity token carries no name. The app saves the name Apple returns on first authorisation, and the backend stores an empty name when there is none (`0026-signup-without-name.sql`).
  - Testing it: use an iPhone or a simulator signed into an Apple ID. Error `AuthorizationError 1000` means the app has no Sign in with Apple entitlement (a build with code signing turned off has none; for the simulator build with `CODE_SIGN_IDENTITY="-"`) or the simulator has no Apple ID. A device build needs the signing key in the login keychain, so build from the Mac's desktop session rather than over SSH. To prove the revoke, check Apple still accepts the stored refresh token before deleting the account and answers `invalid_grant` after.
  - Deleting an account twice quickly is harmless: the confirm button shows it is busy, and the backend answers ok if the user is already gone.
- Password reset emails link straight to `https://giftamizer.com/recover?token_hash=...`, so the link opens the app through a universal/app link when installed. This needs the backend `mobile` branch's email template.

## Links that open the app

- iOS: every `https://giftamizer.com` URL (`{ "/": "*" }` in `public/.well-known/apple-app-site-association`) plus the Associated Domains entitlement. The file is served by the website, so changing it needs a website deploy, not an app build; phones refresh it through Apple's CDN within about a day. iOS still opens the website for an address typed into Safari or a link tapped on giftamizer.com itself.
- Android: every `https://giftamizer.com` URL, the home page included (an intent filter with no path in `AndroidManifest.xml`, `autoVerify`). Store build 4 (3.0.0) predates this and gets it from a Play Console deep link patch (path pattern `/.*`, which can't match the bare domain with no slash). Verification needs `https://giftamizer.com/.well-known/assetlinks.json` containing the SHA-256 fingerprint of the **release signing key** (and of Play App Signing's key once uploaded to Play). `public/.well-known/assetlinks.json` lists both (Play App Signing and the upload key); it goes live with the next website deploy.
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

On Windows, `cap sync` writes that symlink's path in `Package.swift` with a backslash, which Xcode can't read. `scripts/fix-spm-paths.mjs` runs after every sync and update (the `capacitor:*:after` scripts in `package.json`) and changes it back.

## Updating the app without a store release (over the air)

The apps carry a full copy of the web app and check our own backend for a newer one. No Capgo account or server is involved: `@capgo/capacitor-updater` only needs the one endpoint `app-update` (Giftamizer-Supabase `volumes/functions/app-update`). It is pinned to 8.54.2, which declares Capacitor 8 but compiled on Android with Capacitor 9. On iOS the first published build (2026-12-06) was checked on a real iPhone: it asked `app-update`, downloaded the zip from the signed URL and switched on the next foreground.

**Ship a web change** (new screens, fixes, sorting, anything under `src/`). Do it from a clean, up-to-date `main`, after the change is merged: the version name ends in the commit (`5.1.2-ota.<yyyymmddhhmm>.<commit>`), and that is how you tell later which code a phone has.

```sh
# 1. be on merged main
git checkout main && git pull

# 2. the prod values. The two keys live in /giftamizer/backend/.env on the server (host `trowbox`); never commit them
KEYS=$(ssh trowbox "grep -E '^(ANON_KEY|SERVICE_ROLE_KEY)=' /giftamizer/backend/.env")
export REACT_APP_SUPABASE_ANON_KEY=$(echo "$KEYS" | grep '^ANON_KEY=' | cut -d= -f2-)
export SUPABASE_SERVICE_ROLE_KEY=$(echo "$KEYS" | grep '^SERVICE_ROLE_KEY=' | cut -d= -f2-)
export SUPABASE_URL=https://api.giftamizer.com
export REACT_APP_SUPABASE_URL=https://api.giftamizer.com
export REACT_APP_GOOGLE_NATIVE=true
export REACT_APP_GOOGLE_IOS_CLIENT_ID=...   # the defaults are in ios/App/ci_scripts/ci_post_clone.sh
export REACT_APP_GOOGLE_WEB_CLIENT_ID=...

# 3. build, zip, upload, make it current
npm run ota:publish
```

It ends with `Published 5.1.2-ota.<stamp>.<commit>`. That is the whole release: nothing else to deploy for the apps. (The website is separate: build and start the frontend image on trowbox, see `/giftamizer/deploy.md`. Do both when a change should reach the web and the apps.)

Phones check each time the app opens or comes back to the foreground and download a newer build in the background (a few seconds). When it is ready, the app shows "A new version of Giftamizer is ready" with a **Restart** button (`NativeBridge`). Restart switches to the new build at once and reopens the same screen. If the person ignores it, the updater installs it when the app next goes to the background, so the next open runs it. The prompt is web code, so it only appears from the update after the first build that contains it. The new build must start and call `notifyAppReady()` (done in `NativeBridge`) within 15 seconds, otherwise the phone rolls back to the previous build on its own.

**New installs and store updates.** A phone still on the web code that came with its store build is only offered an update made from newer code, so releasing a store build ahead of the last published update never moves new installs back to older code. `capacitor.config.ts` stamps the store build with the commit time of its code (sent to `app-update` as `defaultChannel: "builtin-<unix seconds>"`; we have no channels), and `publish-ota.mjs` adds the update's `commit_time` to the manifest. A phone already on an update is offered whatever is current, so publishing an older commit still rolls those phones back. Store builds made before this stamp existed get the current update, as before.

**Check it landed:** open My Account on a phone; the last line should end in the new commit (`… web build 5.1.2-ota.<stamp>.<commit>`). A phone that is still on an older build shows the older commit.

**Roll back:** publish the previous good commit again (`git checkout <commit>` then the same steps; each publish becomes the current one), or `npm run ota:publish -- --pause` to stop offering updates.

- `npm run ota:publish -- --min-native 1.2.0` only offers the build to apps whose native version is 1.2.0 or newer. **Use this whenever a change needs native code** (a new plugin, permission or entitlement), then ship the store build; older apps keep their current web build instead of breaking.
- `npm run ota:publish -- --pause` stops offering updates.
- `node scripts/publish-ota.mjs --dry-run` zips `build/` and prints where it put the zip, without uploading (no keys needed). The script writes the zip itself, so it runs the same on Windows, macOS and Linux with Node 22.2 or newer; no `zip` program is needed.
- A new store build starts from the web code inside it, and updates apply again on top.
- **What needs a store build:** only native changes (a new plugin, permission, entitlement or Info.plist key). Options passed to a plugin from JavaScript, such as `useProperTokenExchange`, are web code and ship over the air.
- **Build the update with the store build's values.** Besides `REACT_APP_SUPABASE_URL` and `REACT_APP_SUPABASE_ANON_KEY`, set `REACT_APP_GOOGLE_NATIVE=true` and the Google client IDs (the defaults are in `ios/App/ci_scripts/ci_post_clone.sh`). Leaving the iOS client ID out would turn native Google sign-in off on iOS.
- **Telling which build a phone runs:** My Account shows the store version and the web build at the bottom (`built-in` is the web app that shipped in the store build; anything else was installed over the air). On the server, a phone that updated shows as an `app-update` request followed by a download of `app-bundles/<version>.zip` in Kong's log, and later requests are answered "already up to date".
- Backend setup: apply `0024-app-bundles.sql` to production, deploy the `app-update` function, and keep `main/index.ts` (it lets this one function through when `FUNCTIONS_VERIFY_JWT` is on). Old zips pile up in the `app-bundles` bucket; delete them in Studio when you like.
- The zip is checked against a SHA-256 from the manifest and downloaded over a signed HTTPS URL. There is no code signing yet, so anyone with the service-role key can publish: treat it like a deploy key.

## App icon and launch screen

Both are the white gift on emerald (`#059669`), drawn from the app's own `GiftIcon`. Rebuild them with `node artwork/render.mjs mobile`; don't edit the files by hand.

- **Android:** an adaptive icon built from the vector `drawable/ic_launcher_foreground.xml`, which is also the monochrome layer for Android 13+ themed icons. There are legacy PNGs in `mipmap-*`. The launch screen uses `drawable/splash_icon.xml` on `@color/ic_launcher_background`, set in the launch theme in `values/styles.xml`.
- **iOS:** `AppIcon.appiconset` (one 1024px icon) and `Splash.imageset`.

## Releasing

**Android store build.** The upload keystore lives outside the repo at `~/.giftamizer-signing/upload-keystore.jks` with `keystore.properties` beside it (override the path with `GIFTAMIZER_KEYSTORE_PROPERTIES`). Back it up: losing it means a Play upload-key reset. Bump `versionCode` in `android/app/build.gradle` (it must beat everything already on Play), then, with the production `REACT_APP_*` values in the environment (`https://` URL, `REACT_APP_GOOGLE_NATIVE=true`), build the web app, run `cap sync android` (Node 24) and `./gradlew bundleRelease` (JDK 21). Upload `android/app/build/outputs/bundle/release/app-release.aab` to Play.

Changes to the web app reach the website immediately. Changes to `android/`, `ios/` or any native plugin need a new store build; anything else can go over the air as above.
