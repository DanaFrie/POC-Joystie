# Joystie phone apps

Native helpers that run on the child's phone and report daily screen time to the backend.

| Folder | Platform | Status |
|---|---|---|
| `android/` | Android (`joystie.child.app`) | In progress. Usage access via `UsageStatsManager`. See `android/README.md`. |
| `ios/` | iOS | Not started. iOS families stay on screenshots. |

## Shared contract (both platforms)

- **Environments:** every app ships an `intgr` build (Firebase `joystie-poc`) and a `prod` build (`joystie-poc-prod`) that can be installed side by side. A pairing code only works in the app of the same environment.
- **Pairing:** a 6-digit code from `createDevicePairing` (parent dashboard tile or ops console). The response has `appLink` (`joystie-intgr://` or `joystie://`) and, on prod only, `playUrl`. The app calls `claimDevicePairing` with the code and signs in with the returned custom token (`role: 'child_device'`, `childId`).
- **Upload:** `ingestDeviceUsage` with up to 8 days of `{ date: 'yyyy-mm-dd', minutes }` in the phone's local day, plus `tz` and `appVersion`.
- **Child state:** `children/{childId}.screenTimeDevice` with `platform: 'android' | 'ios'`.

Backend code: `functions/src/deviceUsage/`.
