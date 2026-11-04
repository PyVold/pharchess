# Staff broadcast trial

Open **Administration → Broadcast studio beta**, or `/broadcast`.
Only the site owner and existing `admin` / `moderator` members can control the trial.
This role-based trial does not grant other admin permissions.

## Desktop trial without a video service

1. Select your current game (including PC/private/locked games), a public game, or a public tournament. Your games appear first. Only your own seat authorizes exporting a non-public game. Whole private tournaments remain excluded.
2. Prepare the preview, then open the clean view or copy its OBS link.
3. In OBS add a Browser Source at 1280 × 720 with this link, or capture the preview window.
4. Configure YouTube/Facebook and the stream key in OBS. Start and stop that external stream in OBS.

The capability link expires after four hours. It only permits reading this one
presentation. Session catalogs and control links are restricted to their creator. It honors tournament spectator delay and is revoked when the session
ends or its creator loses their staff role. It is not an admin login.

## Direct streaming from the app

The adapter uses LiveKit Cloud's `StartEgress` WebSource API. No external stream
is created until a staff member explicitly presses Start direct streaming.
The site Worker coordinates the job. LiveKit renders the clean page and encodes
720p H.264 for YouTube / Facebook RTMPS destinations.

Configure these production environment variables on the existing Site, then deploy:

- `LIVEKIT_URL`: the LiveKit project's `https://...livekit.cloud` URL (`wss://` is also accepted).
- `LIVEKIT_API_KEY`: the project's API key.
- `LIVEKIT_API_SECRET`: its server secret.
- `BROADCAST_SIGNING_SECRET`: an independent random signing secret, recommended.
  Existing `TOURNAMENT_CRON_SECRET` is a domain-separated HMAC fallback for preview
  links. Do not rotate a signing secret during an active broadcast.

Prepare an event in YouTube Studio / Facebook Live Producer and enter its stream
key in the studio. Channel OAuth and event creation are not part of this trial.
Destination keys are sent over HTTPS to the backend and provider, never stored in
the database, localStorage, audit details or source links. They are cleared from
the form after submission. The provider can retain them as part of its job data.

One direct broadcast may run at a time. Each session has a four-hour limit.
Provider charges apply. Preview does not use the provider.

## Recovery and validation

The existing authenticated minute maintenance job reconciles broadcast sessions.
It stops jobs on expiry, source completion, explicit stop or staff revocation.
Single-game sessions pin the source round and stop after its delayed result is
visible, including resignations, draws and timeouts. Rematches need a new
session. Provider-list failures do not prevent stopping known egress IDs.
Provider requests use manual redirect handling supported by Cloudflare Workers.
Uncertain starts keep the durable global lock until provider reconciliation.
Late jobs discovered after a timeout are stopped too. Failed stop attempts are
retried and surfaced as a failed maintenance stage. Session links expire even
when the scheduler is unavailable. Expired terminal sessions are retained for
24 hours to catch delayed provider starts, then removed.

Transport connection means the provider is connected. It does not prove that
YouTube or Facebook has made the event publicly visible. Verify the platform's
preview and publication state there.

Run `node scripts/test-broadcast.mjs`, `node scripts/check-languages.mjs`,
`node scripts/test-tournaments.mjs` and TypeScript checks.
Tests mock LiveKit and do not publish real streams. A complete external test
requires the service credentials and an unlisted/private event selected by the owner.

References:
- https://docs.livekit.io/reference/other/egress/api/
- https://github.com/livekit/protocol/blob/main/protobufs/livekit_egress.proto
