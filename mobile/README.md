# PharChess mobile

## Android Native test build (2.0.1, build 4)

Android uses platform Activity, native layouts and a Canvas chessboard. App content does not use a WebView, Trusted Web Activity, Chrome or a bundled website. The native HTTPS client connects to the existing PharChess APIs and stores session credentials with Android Keystore encryption.

The native shell now follows the current mobile website: temple-wall artwork, Tut logo, inline AR/EN/FR controls, five-tab navigation, dashboard and quick play, play-method cards, and server-controlled piece sets. Search time uses a monotonic clock and resumes after backgrounding. The board fits the available viewport and uses rasterizations of the actual website pieces. Local training and the temporary custom-position editor use a bundled chess rules interpreter with no WebView. Local training search uses a 1.2-second budget and levels 1–3, rather than the web worker implementation.

The current test build includes guest matchmaking and pool bots, signed-in matchmaking, rooms and invitations, live spectating, player accounts, friends, tournaments, history and move-by-move historical replay. Server move validation, ratings, clocks, disconnect rules and rematches use the same backend as the website. Full engine analysis, background push delivery and the complete web administration interface are not included in this test build.

Google and ChatGPT authentication open the system authentication browser and return using a PKCE-bound, single-use handoff. The app never reads browser cookies. API sessions are revocable and expire after seven days.

### Build Android

Use JDK 21, Android SDK 36 and the Gradle wrapper.

```sh
cd mobile/android
./gradlew --no-daemon :app:testDebugUnitTest :app:assembleDebug
```

The APK is written to `app/build/outputs/apk/debug/app-debug.apk`. Tests cover native startup with no browser, API search, rejected authentication callbacks, board moves and incoming links. Robolectric downloads its Android test runtime on first use. An offline runtime directory can be supplied with `PHARCHESS_ROBOLECTRIC_SDK`.

The application ID is `com.osamaaboelfath.pharaohchess`. Updating an existing installation requires the same signing key. A test APK with a different signing key requires removing the previous test installation first. Physical-device verification is still required for OS-specific authentication return and hardware behavior.

For a signed Play bundle, configure `PHARAOH_KEYSTORE_FILE`, `PHARAOH_KEYSTORE_PASSWORD`, `PHARAOH_KEY_ALIAS` and `PHARAOH_KEY_PASSWORD`, then run `node mobile/scripts/android-release.mjs`.

## iOS / older bundled client

The Capacitor project under `mobile/ios` remains the earlier bundled guest/offline client. This task changes the Android APK and the live website. It does not produce an iOS IPA.

```sh
cd mobile
npm ci
npm run check
npm run sync
npm run ios
```

Use macOS/Xcode and the appropriate Apple signing team to build iOS. The bundled client source remains available under `mobile/src` for that project. Android connects to the live APIs and does not depend on that guest transport.
