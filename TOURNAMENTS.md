# Tournament operations

Administrators use **Manage tournaments** in the existing admin panel or the Tournaments navigation item. Site administrators remain trusted ChatGPT identities matched to SITE_ADMIN_EMAIL. Google players can participate and receive delegated organizer/arbiter roles using their public friendship code.

## Lifecycle

1. Create a draft, choose the format, time control, eligibility, entry cap and local start time. Upload an optional PNG/JPEG/WebP cover up to 2 MB.
2. Publish registration. Private events require the invitation code from the organizer's share link. Registration is account-only, unique, rating-gated, capacity-controlled and checked against overlapping events.
3. Approve entries when enabled. Vacant places promote the oldest waiting entry. Players confirm attendance during the configured check-in window, unless check-in is disabled.
4. The event starts when the scheduled time is reached and enough checked-in players are present, or an organizer starts it. If the minimum is not met, players can still register and check in for 15 minutes after the scheduled time. If nobody is eligible by then, the event cancels automatically. If some players are eligible but too few to start, an organizer can intervene.
5. Pairings create real server-owned game rooms and account seats atomically. Game results and site Elo use the existing exactly-once ledger. Ordinary rematches are forbidden for tournament games.
6. Swiss and team rounds, round robin and group stages advance after all current fixtures finish and the break passes, unless manual rounds are enabled. Arena players request their next pairing explicitly after their current game. Arena stops assigning at its deadline; games already started finish normally.
7. Finish, export results and publish the podium. Public events contribute monthly placement points: 10/7/5 for the top three, 3 for places 4–10, 1 for other participants. Months use UTC. Profile trophies link back to the event.

## Formats

- Arena: 2 points for a win and 1 for a draw. Optional doubled win points beginning with the third consecutive victory. Immediate repeats are avoided when another opponent is available.
- Swiss: bounded backtracking chooses opponents near the same score, prevents repeat opponents, restricts colour imbalance and three consecutive identical colours, and rotates byes. This is the site's Swiss pairing implementation, not FIDE-certified Dutch software. If no admissible pairing can be found within the bounded search, pairings pause and the organizer receives an audit-log reason rather than silently generating repeats.
- Round robin: a fixed circle schedule, including forfeits for withdrawn players, visits every original pair exactly once.
- Knockout: seeded elimination with byes. A draw creates a fresh faster tiebreak game with swapped colours; it does not advance either player.
- Groups: round robin within balanced seeded groups, then the top two from each group enter elimination finals. The first finals pairing avoids a same-group opponent when possible.
- Teams: individual Swiss games against players outside their own team. Team standings aggregate members' points. This is not a board-by-board team-versus-team match system.

## Rules and integrity

The default cap is 32 entrants, with a hard maximum of 64; round robin and groups are limited to 32. Swiss/teams allow up to 12 rounds, Arena 10–240 minutes, and a total fixture bound of 2,000. The server refuses an impossible round count at start and pauses an unpairable Swiss round.

Arrival grace is 60–300 seconds. Presence is authenticated. If nobody opens a match within 15 minutes of the start, the tournament cancels and the rooms close without points or Elo. Once any player arrives, the normal per-room arrival grace applies. A player who misses the room arrival deadline is marked withdrawn and the opponent wins by forfeit. Scheduled round-robin and group opponents receive a walkover without a room. A forfeit before both sides move affects tournament points only. Double absence produces zero tournament points and no Elo result. Game clocks remain paused until the first legal move, including rematches and quick play. The arrival/disconnect deadline is separate from playing time. Afterwards server clocks and disconnect adjudication apply. Withdrawing/disqualification forfeits outstanding games. Cancellation ends unfinished games without Elo. Arbiters may correct finished non-elimination tournament points with a reason, without rewriting the general rating ledger. Corrections that could alter already-created knockout qualification are refused.

A version-checked tournament update and guarded room/seat/outbox inserts commit in one D1 batch. Concurrent joins, starts and refreshes cannot exceed the cap or create duplicate fixtures. The public response removes internal account IDs, owner IDs, role maps and private invitation codes. Private events require membership, delegated staff access or the invitation code.

Spectator delay applies to both polling and streaming board views and PGN exports, using server timestamps per move. Tournament participants keep their live board view. Ordinary tournament metadata and standings are current; the configured delay is for board positions, not an embargo on all results.

## Notifications and timing

Registered push devices upgrade their subscription encryption keys when they visit the site. Tournament push payloads use RFC 8291 ECDH/HKDF/AES-GCM encryption, alongside existing VAPID authorization. There is a durable, leased notification outbox with bounded retries. No plaintext names, invitation codes or player IDs are included in provider request URLs. Legacy devices without encryption keys keep in-app notices until their next visit upgrades their registration.

Creation of a game, check-in reminders, announcements, completion and cancellation queue notifications. Players must have enabled browser notifications. An in-app tournament notice remains available independently of push permission.

Supabase pg_cron invokes POST /api/maintenance every minute via pg_net, even when no browser is open. The bearer credential is stored in Supabase Vault and the Sites secret TOURNAMENT_CRON_SECRET, never in source. The endpoint only performs bounded maintenance, never arbitrary SQL or administrator actions. A 45-second D1 lease makes duplicate deliveries safe. Completed calls persist their success timestamp in maintenance_status, visible in the admin dashboard. Active game and tournament requests also trigger processing for faster updates. Each call processes eight due tournaments and up to sixteen push notices in batches of four, reconciles thirty ordinary games for timeout/disconnect results, and checks the private daily backup. Backlogs continue on the next tick.

Deployment procedure: configure the credential on both sides, publish the endpoint, run the query in operations/tournament-cron.sql, inspect the HTTP response and the next scheduled run, then read back the admin heartbeat. Do not count a saved job as a verified execution. The job uses the existing Supabase project without creating a paid subscription. Normal provider quota and availability still apply.

Weekly/30-day repetition creates an empty next edition once the current event finishes or is cancelled automatically for lack of attendance. This is idempotent; copied events retain the series ID and settings but have fresh invitation codes and no participants.

## Verification

Run npm run check. The tournament integration test applies real migrations to SQLite and exercises complete four-player events for all six formats, knockout draw replay, authenticated game results, role boundaries, invitations, capacity races, waiting-list promotion, duplicate starts, double absence, recurring editions, outbox insertion, exports, moderation and monthly standings. Push encryption has an authenticated round-trip/tamper test. Real-device push receipt and two-phone browser UI flows require separate end-to-end verification.

## Live spectators and room privacy

Watch live lists joined, unfinished games without a password and public running tournaments. Friend invitation rooms without passwords are now watchable too. Waiting challenges stay separate. No room passwords, seat secrets, internal account IDs or board positions appear in the discovery response. Tournament board delay still applies to polling and streaming.

Room creators may add a 6–128 character password. PBKDF2-SHA256 with a random salt and 100,000 iterations stores a verifier only. Successful unlock grants a signed, HttpOnly, Secure, SameSite=Lax cookie for one day. Anonymous discovery excludes protected rooms. All board, stream, room profile and rating endpoints enforce access, as does seat joining. Existing authenticated players and valid seat tokens retain access. Player chat remains private to the two players. Private tournament rooms require membership, authorized staff access, or the tournament invitation grant. Viewing the private tournament by its invitation link grants access to its boards. Public profile trophies do not reveal private tournaments to other viewers.

Regression tests include protected GET/stream/join, invalid password and tampered cookie, guest and account recovery, private tournament board access, public discovery, read-only spectators, scheduler authentication and duplicate suppression.
