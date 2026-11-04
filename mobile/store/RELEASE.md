# Android 1.1.0 update

Android build 2 launches the complete canonical PharChess website through a verified Trusted Web Activity. It includes the existing authenticated website features and home dashboard. The Android data inventory must reflect the complete website account, social, ratings, tournaments, chat and notification behavior. Do not use the older guest-only inventory below for Android 1.1.0. Native device verification and store publication are still outstanding. The current asset-link association is for the test signing certificate; production signing must be associated separately.

The following older notes apply to the bundled iOS/1.0 client:

# Store release preparation

## Identity

- Display name: شطرنج الفراعنة / Pharaoh Chess / Échecs des Pharaons
- Bundle/application ID: `com.osamaaboelfath.pharaohchess`
- Version: 1.0.0, build 1
- Backend: existing public Pharaoh Chess Site
- No advertisements, purchases or analytics SDKs are added by this native project.

## Draft store descriptions

Arabic: العب شطرنج بطابع فرعوني بقطع مجسّمة وألوان الأزرق والذهبي. افتح غرفة وشاركها مع صديق، حضّر بري موف، أو العب مع شخص بجانبك بدون إنترنت. يدعم العربي والإنجليزي والفرنساوي.

English: Play chess with Egyptian 3D pieces in a lapis-and-gold setting. Invite a friend to an online room, queue a premove, or play two-player chess on one device offline. Supports Arabic, English and French.

French: Jouez aux échecs avec des pièces égyptiennes en 3D dans un décor bleu et or. Invitez un ami dans un salon en ligne, préparez un précoup ou jouez à deux sur le même appareil hors ligne. Disponible en arabe, anglais et français.

## Data inventory for the owner to review

Online guest play sends player nicknames, room IDs, moves and optional chat messages to the existing game server. Room seat credentials are stored on the device and sent only to that backend. Local game history and preferences stay on the device. PGN export writes a file in the app's cache and shares it only when the user chooses the share action. No phone contacts, camera, location or microphone access is requested. Native registration/account creation is not included.

Do not describe this as collecting no data: online names and messages reach the server. The App Store privacy form and Google Play Data Safety form must reflect the final server operation and retention policy. The included Apple required-reason manifest covers app file timestamps used by the filesystem plugin, and does not replace these forms or a privacy policy.

## Still needed from the owner

1. Google Play Console account and Apple Developer/App Store Connect account.
2. Android upload signing key, Apple team/provisioning setup, and a Mac or macOS build runner.
3. Support contact email, public support/privacy policy URLs, and the intended age group.
4. Actual screenshots from real device/simulator builds. Do not submit the generated design mockups as app screenshots.
5. Device testing: both boards, dragging/premoves, offline saves, reconnection, guest room security, sharing and PGN export.
6. Final app icon review, content rating and privacy answers, and store review. New personal Google accounts may have closed-testing requirements.

No store listing, paid developer registration, signature, or submission has been made by this project.
