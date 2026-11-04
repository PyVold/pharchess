# Pharaoh Chess: UX and administration review — 2026-10-28

## Delivered

- Six administration areas: overview, players, matches/reviews, reports, site controls/backups and audit history. All reads and mutations require the existing verified ChatGPT administrator identity on the server.
- Player search, sorting, pagination, country, profile creation date, recorded last activity, W/D/L totals, best category rating and CSV export (5,000-row maximum). Private notes, profile rename, expiring play/chat restrictions and reversal require an administrator; sensitive changes ask for confirmation and a reason.
- Activity metrics distinguish recent authenticated visits from an actual login. Daily unique activity is collected from this release; historical daily activity is not fabricated.
- Match review includes PGN replay, optional limited-depth local analysis, move intervals where recorded, human review states and notes. Pending cheating reports, frequent repeat opponents and very short rated games are triage indicators, never automatic proof or automatic bans. No engine-accuracy or cheat-detection claim is made.
- Reports now attach to a rematch round; existing reports without a round remain identifiable as legacy records. Cancelling an ordinary current game uses optimistic concurrency and does not change Elo. Tournament games stay under tournament administration.
- Site announcement, temporary new-game/chat controls, existing tournament management, private backup creation/download and append-only administrator action history.
- Training page has a compact toolbar, visible capture strips, user board preferences, and confirmation before replacing saved practice. Promotion dialogs are localized and keyboard accessible.
- Task pages remove the large decorative banner. Navigation URLs and browser Back follow the selected section. Going home from an active match retains the seat and heartbeat; opening another match is guarded. Global feedback remains visible outside the mobile tools sheet.
- Queen-capture cinematics are disabled below a 10-minute base control, including untimed games. At 10 minutes or more the server freezes both clocks for the 5.2-second scene and resumes automatically.
- Native guest transport supports the public discovery areas and tournament text exports, preserves Request headers/body and text response content, rejects foreign API destinations, and honors aborted requests. Native back/deep links preserve active games. Account features explicitly direct native guests to the web.

## Verification

- Root TypeScript check and complete automated regression suite passed: legal moves, clocks/cinematic threshold, premoves/conditional recaptures, Elo settlement/races, auth and role boundaries, moderation enforcement and reversal, activity ownership, private notes, audit, reports by round, all six tournament formats, private spectators, push, input/annotations, audio and training restart, translations, route round trips and native transport.
- Native TypeScript, Vite build, Android/iOS Capacitor synchronization and bundled-asset/security checks run for this release.
- Desktop browser review is performed against the deployed version. This environment does not provide a physical phone, Android SDK/signing or Xcode: no native APK/AAB/IPA or store release is claimed. The web/PWA publication and native source synchronization are distinct deliverables.

## Operational bounds

- Root administration remains tied to the existing verified ChatGPT account. Google accounts do not gain administrator access from client metadata or matching email alone.
- Legacy profiles receive public identifiers without invented activity dates. Dates shown as registration mean profile creation, not OAuth provider registration.
- Timing intervals include thinking, network and cinematic time and are not suitable as sole evidence of misconduct.
- Existing backups retain the established 5,000-row/table and 8 MiB safety bounds. Backups are private and preserved; no automatic deletion was introduced.
