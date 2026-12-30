# Buildesk People for Android

The Android app is a [Capacitor](https://capacitorjs.com/) 8 shell. It loads the existing Buildesk People web app and Node API over HTTPS. The phone does not ship the SQLite database, server code, or secrets. Web development is still `npm run dev`.

This is a Vite React SPA plus a Node HTTP API, not TanStack Start. The shell still loads the live server URL so session cookies stay first-party and a normal deploy updates every installed app.

## Versions

| Package | Version |
| --- | --- |
| `@capacitor/core`, `@capacitor/cli`, `@capacitor/android` | 8.6.2 |
| `@capacitor/app` | 8.1.2 |
| `@capacitor/status-bar` | 8.0.4 |
| `@capacitor/keyboard` | 8.0.6 |
| `@capacitor/network` | 8.0.1 |
| `@capacitor/browser` | 8.0.5 |
| `@capacitor/splash-screen` | 8.0.2 |
| `@capacitor/filesystem` | 8.1.7 |
| `@capacitor/share` | 8.0.4 |

Capacitor 8 needs Node.js 22 or newer, JDK 21, and Android Studio. The Android project targets SDK 36 and minimum SDK 24 (`android/variables.gradle`).

## Prerequisites

1. Node.js 22.x or newer.
2. JDK 21. Set `JAVA_HOME` if `gradlew` cannot find Java.
3. Android Studio with Android SDK 36 and build-tools.
4. A device with USB debugging, or an emulator for API 24 or higher.
5. The Buildesk People server, reachable at an HTTPS origin. For a debug emulator only, HTTP to `10.0.2.2` is allowed behind an explicit flag. Release builds reject it.

Confirm the package id before the first install you keep. It is `com.buildesk.people` in `capacitor.config.ts` and `android/app/build.gradle`. Changing `applicationId` later installs a second app.

## Server URL

The shell does not bake the host into source. Production is `https://hrms.cravingcodetech.in`.

```bash
# .env (gitignored) or the shell environment
CAPACITOR_SERVER_URL=https://hrms.cravingcodetech.in
```

`npm run android:sync` reads only `CAPACITOR_*` keys from `.env`. It does not print other secrets.

Debug against the local Vite server from an emulator:

```bash
CAPACITOR_SERVER_URL=http://10.0.2.2:5173
CAPACITOR_ALLOW_CLEARTEXT=1
npm run android:sync
```

The Vite proxy forwards `/api` to the Node server. A `Secure` cookie is dropped on HTTP. Production already sets `Secure` when `X-Forwarded-Proto` is `https`.

Do not set `CAPACITOR_ALLOW_CLEARTEXT` for any build you ship. Release sync deletes that flag and refuses an `http://` URL.

`CAPACITOR_DEBUG_WEBVIEW=1` turns on WebView debugging for that sync only. Release sync turns it off.

## Local run

```bash
npm ci
npm run android:sync
npm run android:open
npm run android:run
```

Without `CAPACITOR_SERVER_URL`, the shell shows a setup page and does not pretend to save data.

Web scripts are unchanged: `npm run dev`, `npm run build`, `npm start`.

## Debug and release

| | Debug | Release |
| --- | --- | --- |
| Sync command | `npm run android:sync` | `npm run android:release` (syncs first) |
| Server URL | HTTPS, or loopback HTTP with `CAPACITOR_ALLOW_CLEARTEXT=1` | HTTPS required |
| Cleartext | Loopback hosts only, in `src/debug` network security config | Off. System CAs only |
| WebView debugging | Only if `CAPACITOR_DEBUG_WEBVIEW=1` at sync | Forced off |
| Signing | Debug keystore from Android SDK | `android/keystore.properties` (not committed) |
| Cookies | HTTP debug must not require Secure cookies | HTTPS required |

The URL and debug flags are fixed at `cap sync`, then copied into `android/app/src/main/assets/capacitor.config.json` (gitignored). Use `npm run android:release` so the sync and the Gradle checks run together.

## Signed APK / AAB

Create the upload key outside the repo. Copy `android/keystore.properties.example` to `android/keystore.properties` and fill the passwords locally.

```bash
npm run android:release
```

That writes an AAB at `android/app/build/outputs/bundle/release/`. For a sideload APK after the same release sync:

```bash
cd android
.\gradlew.bat assembleRelease
```

To publish a download, put the signed APK at `public/downloads/people.apk`, raise `versionName` / `versionCode` in `android/app/build.gradle` and `public/native-release.json`, and deploy. Installed apps show **Upgrade app** when the reported version differs. Android shows its own install confirmation. The app does not replace itself in the background.

## Phone UI

On a narrow screen the shell uses a bottom bar: Home, Attendance, Leave, People or Tickets (by permission), and More. More opens the existing drawer. Tables already become stacked cards. Clock-in stays on Overview and Attendance.

Attendance location uses the browser Geolocation API inside the WebView. The manifest asks for coarse and fine location. Android shows its own permission prompt on the first punch that requests a position. Location needs a secure context, so clock-in with a position requires HTTPS. Emulator HTTP to `10.0.2.2` is not treated as a secure origin.

Payslip, policy, and CSV downloads on the phone are written to the app cache and opened with the Android share sheet, because a WebView blob download does not land in the Downloads app. Direct `http(s)` file responses still use DownloadManager and include the WebView cookie.

## Brand

The web tokens in `src/styles/global.css` are the source of truth:

| Token | Color |
| --- | --- |
| Primary, status bar, splash | `#1D4ED8` |
| Page background | `#F3F6FB` |
| Foreground | `#0F172A` |

Regenerate launcher icons and splash screens with `npm run android:icons`.

## Session cookies

`buildesk_session` stays an httpOnly cookie: `SameSite=Lax`, `Path=/`, 14 days, `Secure` on HTTPS. The WebView origin is the server origin, so the cookie is first-party. It is not copied to `localStorage`. `CapacitorHttp` is left off.

On resume, the app rechecks `/api/bootstrap`. A dead session returns to sign-in. A network error does not log the user out. The offline banner says new changes are not saved.

## Deep links

`buildeskpeople://app/attendance` opens that path on the configured server after the path is checked: one leading slash, no scheme, no `..`, no credentials, and no other host. HTTPS links are accepted only when their origin is the WebView’s current origin.

## Troubleshooting

**Login cookie does not stick.** The site must be HTTPS, or HTTP debug on a loopback host. The URL in the shell and the URL that set the cookie must be the same origin.

**Network error.** The banner means the server has not accepted new work. `offline.html` is the WebView load-error page. Its retry button loads `CAPACITOR_SERVER_URL` only when that value is `https://`.

**Back closes the app too soon.** Back should dismiss an open dialog or drawer first. From `/` or `/signin` it asks before exiting.

**Stuck on the splash logo.** The splash must hide even when the live website has not yet been updated with the native bridge. Install a build synced after `launchAutoHide` was turned on. If the logo stays, uninstall Buildesk People and install the new APK.

**Clock-in cannot get a location.** Allow location for Buildesk People in Android settings, and keep using HTTPS so the browser geolocation API is available.

**Gradle reports `Unsupported class file major version`.** Use JDK 21.

## Checks that are not a device test

`npm run android:sync` checks that Capacitor can read the config and copy the shell. A release build also needs the Android SDK, a JDK, and a keystore. Signing keys are not in this repo.
