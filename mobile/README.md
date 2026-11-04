# PharChess mobile

## Android: complete live app (1.1.0, build 2)

The Android launcher uses Google Android Browser Helper 2.7.4 and a Trusted Web Activity at `https://pharchess.com/`. It runs the same complete application as the website: account sign-in, matchmaking, friend requests/challenges, private/public rooms, rematches, profiles, ratings, tournaments, chat, spectators, training, exports, language preferences and the home dashboard. Updates to the website reach Android without a separate guest-only frontend or copied API transport. The Android launcher never reads authentication cookies or injects credentials.

A compatible Android browser supplies rendering and authentication. The canonical domain is associated with the APK signing certificate using `public/.well-known/assetlinks.json` and the Android `asset_statements` metadata. Browser chrome is hidden only after that association verifies. Login pages on other origins use the browser's normal authentication UI. This does not bypass provider login policies.

The application ID is unchanged, so build 2 can update the previous test APK when signed with the same key. The current website association contains the test APK certificate only. For a release or Play signing key, add its public SHA-256 certificate fingerprint to the domain association before distributing that build. Never publish signing private keys or passwords.

### Build Android

Use JDK 21, Android SDK 36, and the checked-in Gradle wrapper:

```sh
cd mobile/android
./gradlew --no-daemon :app:testDebugUnitTest :app:assembleDebug
```

Output: `app/build/outputs/apk/debug/app-debug.apk`. The Android project does not require `cap sync` or a bundled web build. Notification opt-in uses the website's push subscription and the browser helper's notification delegation service, including Android's notification permission.

Launch URL tests cover the canonical origin, legacy room invitations, profile links, canonicalization from the old site alias and rejection of foreign or malformed URLs. An actual Android device is still required to verify OS-level domain verification, Google/ChatGPT sign-in return, notification delivery and browser behavior.

For a signed Play bundle, configure the existing `PHARAOH_KEYSTORE_FILE`, `PHARAOH_KEYSTORE_PASSWORD`, `PHARAOH_KEY_ALIAS` and `PHARAOH_KEY_PASSWORD` secrets, then run `node mobile/scripts/android-release.mjs` from the repo root.

## iOS / older bundled client

The Capacitor project under `mobile/ios` remains the earlier bundled guest/offline client. This task changes the Android APK and the live website. It does not produce an iOS IPA.

```sh
cd mobile
npm ci
npm run check
npm run sync
npm run ios
```

Use macOS/Xcode and the appropriate Apple signing team to build iOS. The bundled client source remains available under `mobile/src` for that project. Android uses the live site and does not depend on that guest transport.
