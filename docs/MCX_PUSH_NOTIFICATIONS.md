# BullDesk Android MCX push alerts

BullDesk registers for MCX notifications and handles notification navigation. The temporary in-app Test Push control was removed after device verification. All requests use the existing authenticated Vercel proxy; no trading mode, orders, backend deployment or Grok Bot settings change.

## One-time Firebase and EAS setup

1. In [Firebase Console](https://console.firebase.google.com/), select or create a project and register the Android package `com.khilanpatel.nseranking`.
2. Download the Android **google-services.json** into the repository root. It must contain a matching package. It is client configuration (not a service account private key), and the build needs the real file. `app.json` points to `./google-services.json`.
3. In Firebase Project settings → Service accounts, generate an FCM V1 service account key. Upload it **directly** to the Expo project credentials: [khilanpatel15/nse-mobile](https://expo.dev/accounts/khilanpatel15/projects/nse-mobile), Android → FCM V1 Service Account Key. Alternatively, run `npx eas-cli credentials -p android` and select the preview profile. The EAS project ID is `93f24c0e-3146-408b-b8dc-f0eeb90b0a10`.
4. Never commit, paste into chat, or bundle the FCM V1 private key; it belongs only in EAS credentials. See the [Expo FCM V1 setup guide](https://docs.expo.dev/push-notifications/fcm-credentials/).

## Verify and build

```sh
npm ci
npm run typecheck && npm run lint && npm test
npx eas-cli whoami
npm run build:apk # requires eas-cli installed/available on PATH
```

The current app uses the `preview` channel and app-version runtime policy. Native push modules require a fresh APK, so the app version/runtime is bumped to `1.1.0`. **Do not publish these changes to runtime 1.0.0 via OTA.** Future compatible updates may use the preview channel once the new APK is installed. Ensure you build under `khilanpatel15` and install the new preview APK before attempting device verification.

## Physical device acceptance checks

- Open BullDesk, unlock with the PIN, allow Android notifications. Registration posts the Expo token to `/api/mcx/push-token` using the existing session bearer. A cached session from a prior unlock also registers.
- For future delivery diagnostics, the authenticated server POST `/api/mcx/push-test` remains available and broadcasts to registered devices. A successful HTTP response is not proof of OS delivery. There is no test control in the production app.
- Verify foreground sound and banner, then background and lock-screen delivery using a separate test from the server. Android notification settings/DND may override sound or visibility. Do not force-stop the app when testing ordinary background delivery.
- Tap a notification (including when the app was closed normally). If PIN unlock is required, unlock first; the pending tap should open `/mcx` after its navigator mounts. It should not re-open on subsequent launches. Other notification routes are ignored.
- Deny notification permission: the app should still unlock normally without crashing. Enable notification access in Android Settings, then relaunch BullDesk to retry automatic registration.
- Only after verifying all of those, consider muting duplicate Grok Bot alerts if desired. No changes to Grok Bot are part of this release.
