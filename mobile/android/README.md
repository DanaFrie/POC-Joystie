# Joystie Android helper (`joystie.child.app`)

Native helper on the child's phone. It reads daily screen time (Usage access) and sends per-day minutes to the `ingestDeviceUsage` Cloud Function. iOS stays on screenshots.

## Setup

1. Install Android Studio (it brings the SDK and a JDK).
2. Open the `mobile/android/` folder in Android Studio, or build from a terminal:

   ```powershell
   cd mobile/android
   $env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
   .\gradlew.bat assembleIntgrDebug
   ```

   `local.properties` (SDK path) is created by Android Studio, or by hand: `sdk.dir=C\:\\Users\\<you>\\AppData\\Local\\Android\\Sdk`.
3. Firebase config is committed, one `google-services.json` per flavor. The values are not secret (they ship inside every APK); data is protected by Firestore rules, App Check and API key restrictions. If an app is re-registered, download the file again from Project settings in the Firebase console:

   | Flavor | Firebase project | Android app | File |
   |---|---|---|---|
   | `intgr` | `joystie-poc` | `joystie.child.app.intgr` | `app/src/intgr/google-services.json` |
   | `prod` | `joystie-poc-prod` | `joystie.child.app` | `app/src/prod/google-services.json` |

## Flavors

Every feature is built and tested on both. Each flavor talks only to its own Firebase project.

| | `intgr` | `prod` |
|---|---|---|
| App id | `joystie.child.app.intgr` | `joystie.child.app` |
| Name on the phone | Joystie intgr | Joystie |
| Backend | `joystie-poc`, intgr.joystie.com | `joystie-poc-prod`, joystie.com |
| Link scheme | `joystie-intgr://pair?code=` | `joystie://pair?code=` |
| Install | By hand (`assembleIntgrDebug`, Android Studio run) | Google Play; `assembleProdDebug` for local checks |
| Pairing | Code from intgr (ops console or dashboard on intgr.joystie.com), typed or via the intgr link | Play link with the referrer, the link, or the typed code |

Both can be installed on the same test phone. `BuildConfig.ENV`, `WEB_BASE_URL` and `DEEP_LINK_SCHEME` carry the flavor values into code.

Build all four variants: `.\gradlew.bat assembleIntgrDebug assembleIntgrRelease assembleProdDebug assembleProdRelease`.

## Release (Play)

1. The upload key and `mobile/android/keystore.properties` stay outside git (password manager). Play App Signing holds the app key.

   ```properties
   storeFile=../../../joystie-upload.jks
   storePassword=...
   keyAlias=upload
   keyPassword=...
   ```

   `storeFile` is relative to `mobile/android/`. The example points outside the repo.
2. Bump `versionCode` (and `versionName`) in `app/build.gradle.kts`.
3. Build the bundle: `.\gradlew.bat bundleProdRelease`. Upload `app/build/outputs/bundle/prodRelease/app-prod-release.aab` to the Play Console track.

## Before commit

```powershell
npm run build
cd functions; npm run build; cd ..
cd mobile/android; .\gradlew.bat assembleIntgrDebug
```
