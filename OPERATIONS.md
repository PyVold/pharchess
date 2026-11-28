# Pharaoh Chess operations

## Checks
Run `npm run check` before publishing. It covers chess rules, clock transitions,
premoves, PWA cache boundaries, PGN, translations, ratings, API authorization,
concurrent matchmaking, blocks, chat, administration, engine mate and backup restoration.
The GitHub workflow runs the same command when this repository is hosted on GitHub.
Sites publication uses the Sites source helper and its build command.

## Health and errors
`GET /api/health` checks database availability and returns 200 or 503.
The Worker records 5xx and exceptions with the route path and duration, without
query strings, bodies, credentials or player names. Inspect Sites Worker logs.
No external uptime alerting service is configured.

## Live move latency
Game POSTs and SSE subscriptions do not start unrelated bot-pool or tournament maintenance.
Those tasks still run from their catalog and scheduler paths. Read-only game positions and
PGNs share an eight-room cache keyed by room, round and the full SAN history. Mutable
engines always replay independently, preserving move validation and repetition detection.
Capture clips preload for games of at least ten minutes when cinematics are enabled.

## Owner administration
`SITE_ADMIN_EMAIL` is a server-only Sites secret containing the verified owner's
sign-in email. Administration requires the trusted Sites sign-in identity matching
that value. This grants no public access. The owner sees Administration after signing in.
Reports are durable and manually reviewed. No automatic cheating accusation or ban.

## Backups and recovery
R2 `BUCKET` holds private daily JSON snapshots under `backups/YYYY-MM-DD.json`.
A visit to the homepage triggers the daily check in `waitUntil`; there is no cron
schedule and no promise of a new snapshot on days with no traffic. An administrator
can trigger and download a snapshot. A manual run replaces today's snapshot only.
Prior dates are retained. Snapshots include credentials hashed in room state and
must remain private. No public backup route exists.
Snapshots read all persistent game/community tables in one D1 transaction and
verify stored bytes. Volatile matchmaking and rate-limit counters are excluded.
The current safety bounds are 5,000 rows per table and 8 MiB per snapshot. Exceeding
either fails visibly in Worker logs and does not replace the prior snapshot.

Download a backup from Administration, then from the repository root run:
`node scripts/restore-backup.mjs backup.json new-restored.sqlite`
The script refuses an existing destination, applies schema migrations, validates
columns and row counts and runs SQLite integrity_check. It never changes production.
Production recovery requires a hosting-provider database import/restore capability;
the current Sites connector exposes reads, not a production restore operation.

## Product limits
- Training/analysis uses a bounded local alpha-beta engine, not Stockfish and not
  chess.com strength. Levels change depth. Browser Workers keep the board responsive.
- Analysis is offered only for finished saved games, and hidden during the active
  game in the current app. External engines, other tabs and third-party tools cannot
  be prevented by this UI.
- Registered accounts can block/report. Guests can play and chat with a seat token.
- Friends use public codes. Presence means activity within the last 45 seconds.
- Quick-play matches time control and a widening rating band, expires after two
  minutes and ignores queue clients silent for 15 seconds. Matched seats commit atomically.
- Six rated results per pair in 24 hours makes subsequent new games casual. This
  is an abuse limit, not a complete anti-cheat system.
- Public profiles show selected avatars, bio, rating history and peaks. Match PGNs
  stay in the account's match history; opponent emails and internal IDs are not exposed.

## Web app updates and push notifications
- Every build stamps a deterministic source hash into the client, public/app-version.json and sw.js. Clients check every minute while visible and on focus. Reload requires a player click and is disabled during a live match.
- Settings lets signed-in players enable/disable Web Push and request a test. Friend requests and game invitations trigger empty-payload VAPID push. No paid notification vendor is used. Permission must be granted on each device. iOS requires a supported installed Home Screen web app.
- WEB_PUSH_PRIVATE_KEY (private P-256 JWK) and WEB_PUSH_PUBLIC_KEY (base64url raw P-256) are production runtime secrets. Do not rotate without a subscription migration. Push endpoints are private database records and limited to five per account. Invalid/expired subscriptions are deleted on 404/410.
- Push delivery is best effort, bounded to four seconds per service, and does not affect the success of social actions. Notifications contain no names, moves, or private room codes. This release covers friends and invitations, not turn reminders.
- These update and notification controls target the installed web app. The separate Capacitor binary is not updated through this mechanism.
- Google/Facebook OAuth remains unconfigured. A Supabase project exists (pharaoh-chess-auth) but provider application credentials, callback registration, and production provider configuration are required before it can offer sign-in. Existing ChatGPT login remains in use. No payment plan was enabled by this release.

## Google sign-in
- Google uses Supabase Auth and @supabase/ssr PKCE with secure HttpOnly SameSite=Lax cookies. OAuth starts and finishes on https://pharchess.com. Supabase Site URL must be https://pharchess.com and its allowed redirect URL must include https://pharchess.com/api/auth/callback.
- Configure Google OAuth client credentials only in Supabase's Google provider panel. Google Cloud redirect URI is https://kkgnhdtauursbfqgwtof.supabase.co/auth/v1/callback. Client secret never belongs in the site source or client bundle.
- Runtime SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY configure the service. The sign-in button appears only when Supabase reports Google enabled. No service-role key is used.
- Every authenticated external operation verifies the user with Supabase getUser, rejects unconfirmed/anonymous/non-Google identities, and refreshes cookies through the route cookie adapter. Identity is supabase:<user UUID>. ChatGPT identities keep their existing IDs and take precedence when both sessions exist. Accounts are not automatically merged by email. Admin remains exclusively trusted ChatGPT identity.
- Provider enablement, valid OAuth application credentials, production consent publishing and a real Google-account login must be verified before calling the feature fully active.

## Subscriber email campaigns
- Administration → Emails supports rich text, HTTPS images/links/buttons, seven fully written templates in Arabic, English and French, plus a custom blank, saved custom templates, drafts, category/tournament audiences, test-to-self, preview, scheduling, cancellation and delivery counts. Separate `emails` and `send_emails` permissions reuse server-side staff checks and the audit log.
- Players manage news/tournaments/matches in Settings. News, tournaments and matches default to enabled for every authenticated verified address first observed through the shared session endpoint or email settings. Existing accounts are enrolled on their next verified visit because historical player records do not contain email addresses. Explicit saved preferences and global/bounce/complaint suppressions always survive repeat logins. Current preferences are checked at dispatch and on retries. Addresses are normalized and deduplicated per campaign. A newly verified account email receives the same defaults unless the address is suppressed.
- Every message contains an opaque unsubscribe link and List-Unsubscribe/one-click headers. GET renders a confirmation to avoid link-scanner opt-outs. POST needs no login and opts the address out globally, including pending deliveries. Security/account recovery mail is separate. Unsubscribe links are bearer capabilities and private records/backups must remain private.
- Sending remains disabled until runtime secrets `RESEND_API_KEY`, `EMAIL_FROM` and `RESEND_WEBHOOK_SECRET` are configured. Optional `EMAIL_REPLY_TO` controls replies. Configure a verified sender domain in Resend, including the provider's DNS authentication records. No credentials are shipped to the browser. The existing Google/Supabase authentication setup is unchanged.
- Configure Resend's signed webhook at `https://pharchess.com/api/email/webhook` for email.delivered, email.bounced, email.complained, email.failed. Signatures are verified against the raw payload with a five-minute timestamp tolerance. Bounce/complaint suppressions cannot be cleared by player opt-in. Provider webhook retries handle early delivery notifications. Test-to-self notifications are not counted as campaign deliveries.
- Existing authenticated `/api/maintenance` scheduling runs the email queue, with a traffic fallback on homepage/admin email requests. Dispatch processes at most three messages per run. The scheduler interval affects delivery latency. Confirm the existing maintenance scheduler is healthy before enabling scheduled sending.
- A D1 lease serializes background runs and per-delivery claims recover interrupted work. Each delivery uses a stable SHA-256 idempotency key. Retries stop within 20 hours, below the provider's 24-hour deduplication window. Campaign content is immutable once scheduled. Cancelling stops pending work, not messages already in flight. A zero-recipient campaign cannot be scheduled.
- Reports distinguish provider acceptance from confirmed delivery. No open or click tracking is implemented. Automatic event-triggered tournament/match emails remain a separate feature. Template content includes `{{name}}` personalization. The visual template library prepares complete subjects, preheaders, rich content, buttons and branding. Selecting a real event fills tournament dates, format, clock and finished-event standings, or a public match link. Generic variants remain usable without inventing event details. Private invitation secrets and game seat tokens are never embedded.
- Run `node scripts/test-email.mjs` for in-memory API/SQLite integration tests. Provider HTTP and signatures are simulated and no real email is sent. Verify a real test-to-self and signed provider callback after configuring the service, before sending a subscriber campaign.


## Computer player pool

The pool creates 100 service profiles on first activity after migration 0029. Profiles have no login credentials or email subscriptions. Natural names carry a robot icon in live games, spectating, broadcast, profiles, rankings, history and shared replays. Initial ratings span 600–2184, while fixed playing strengths span 500–2282. Earned Bullet, Blitz and Rapid ratings use the normal result ledger.

In Admin → Site controls → Computer players, pause the whole pool or an individual player. Pausing stops new matches and rematches while ongoing games finish. Exhibition concurrency defaults to four, configurable from zero to twelve. These server-side games advance while site requests or spectator streams are active. No client supplies the computer moves.

Matchmaking tries a compatible human first, then an available computer with a compatible current category rating after 15 seconds, and finally the existing unrated Horus PC fallback. Pending alternative-time offers reserve their participants. Atomic room insertion and player reservations prevent concurrent games for a pool player, including rematches. Finished and cancelled games release reservations without deleting profiles, results or ratings.
