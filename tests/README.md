# Duel regression checks

These browser checks exercise both multiplayer modes with two isolated guest clients and a simulated Realtime server. The server deliberately drops a round claim and advance event and enforces a five-presence-call rolling 30-second limit. No production requests or player records are created.

Requires Node.js, a local Chrome installation and `playwright-core` available via Node resolution (or set `PLAYWRIGHT_CORE_PATH` to an installed copy).

Run from the repository:

```sh
node tests/duel-regression.cjs . first_wins drop
node tests/duel-regression.cjs . bonus_race drop
```

The tests assert both clients reach match results, winners and scores agree, and no presence quota violations occur.

## Creator analytics

Run from the game repository (same browser dependency):

```sh
node tests/analytics-regression.cjs
```

The analytics test intercepts every request; it verifies no collection before opt-in/after opt-out, campaign start and solve events, no account or formula payloads, tutorial usage, mobile sizing, dashboard filters and empty states. It uses fictional admin/report data only.

Run `supabase-creator-analytics.sql` in the project's SQL editor before releasing the new client and admin assets. It adds restricted tables and a validated anonymous RPC; aggregate report calls use the existing admin authorization function. A maximum of 500 new sessions and 12,000 deduplicated events per UTC day, plus 150 events per session, limits storage. Data outside the rolling 30-day window is pruned on the next daily ingest or dashboard refresh. New telemetry begins with consenting sessions after rollout; historical saved-account progress is shown separately.

## Private feedback & bug tracker

The new in-game report form asks for category, subject and details only. The existing Google Form and contact-support flow remain independent fallback channels. The private admin inbox does not import those older messages. Reports use a one-report random reference; retries use the same reference and do not create duplicate rows. The server validates field sizes, category, honeypot and reference and caps accepted reports to 10/minute and 100/UTC day globally (it does not attempt to identify players by IP/account). Reports expire after 180 days and are pruned on the next daily submission or admin inbox load. Players can use the separate support email and their reference to request deletion.

Before rollout run `supabase-admin-feedback.sql` in the existing Supabase project after the backend-admin migration. The fresh tables use RLS, revoke raw access from public, anonymous and authenticated roles, permit only the validated submission RPC publicly, and require `is_formula_admin()` for the two admin inbox RPCs. Express mode requires a Supabase-admin sign-in, not environment-only credentials.

Run the mock browser regression and isolated PostgreSQL regression from the repository:

```sh
node tests/feedback-regression.cjs
PGLITE_PATH=/path/to/@electric-sql/pglite node tests/feedback-sql-regression.cjs
```

The PGlite test uses a mock admin guard and role grants, is fully isolated, and checks two migrations, write bounds and validation, retry idempotency, admin/non-admin/anonymous boundaries, status mutations, filters/pagination and retention pruning. No real report submission or admin change is made by either test.

### Private feedback ticket replies and optional linked-account alerts

Run `supabase-feedback-ticket-replies.sql` after the original feedback migration and before publishing the new UI. It is additive and leaves v1 reports and RPCs intact. A legacy v1 report has no capability key and cannot be claimed retroactively. The v2 form generates a 256-bit random secret (64 hexadecimal characters), sends only its SHA-256 hash, and gives the player a canonical private tracking link containing the public reference and secret in a fragment. The standalone `feedback-ticket.html` page immediately removes that fragment, holds the capability in memory, sends it only to the guarded ticket RPC in a POST body, and loads no app/analytics SDK or third-party script. Copying/reopening the private link is intentional; the public reference alone cannot recover a ticket. The original v1 and v2 submit endpoints share the same storage budget.

For authenticated players, the report form optionally links the verified Supabase user ID only when they explicitly check the unchecked-by-default alert box. Replies are explicit admin sends with preview, bounded to 10 × 1,000 characters per ticket and idempotent on retry. A linked account receives a generic per-user notification with public reference only: no player content, reply content, secret or private link. The reply is still stored if that optional alert fails. No email is sent, and existing notification permissions are unchanged. Anonymous reports and linked-account reports both need the saved private link for viewing. Existing 180-day report pruning cascades to keys and replies. The original external feedback form and support email remain available.

```sh
PGLITE_PATH=/path/to/@electric-sql/pglite node tests/feedback-ticket-sql-regression.cjs
node tests/feedback-ticket-regression.cjs
node tests/feedback-regression.cjs
```

All tests use isolated synthetic records and mock external requests. Ticket SQL tests include the actual notification table/validator definitions, legacy claim denial, shared submit budgets, capability isolation, idempotent retries, account opt-in and admin guards, optional alert failure, no public raw access, and expiry cascade. Browser tests exercise player, tracker and admin routes at 320, 390 and 1366 pixels; no real message or report is created.

### Guest campaign access and analytics threshold
`guest-world3-regression.cjs` uses a mocked browser and synthetic account to validate three guest worlds (18 challenges, including repairs), World 4 signup gate, preservation of local progress and the existing admin gate toggle. Run with `PLAYWRIGHT_CORE_PATH` as above. No live network or user records are created.

Existing creator analytics already accepts gate event world numbers. The optional `supabase-creator-analytics-world4.sql` migration changes only the existing admin report RPC to return exact World 4 counts alongside its existing World 3 fields, preserving history and access. Until installed, the UI reports World 4 starts from the existing worlds aggregate and candidly marks its gate count unavailable. Run `PGLITE_PATH=/path/to/@electric-sql/pglite node tests/creator-analytics-world4-sql.cjs` to verify the migration in an ephemeral DB.

## Quick Match bot fallback

Quick Match looks for a human for ten seconds and then starts a clearly labelled local Formula Fable Bot if none is confirmed. Updated clients use per-search IDs and an offer/accept/commit flow; an accepted peer that never enters the matched room also falls back after a bounded grace period, never before the initial deadline. The bot is local and never appears in online presence or human head-to-head records. Both duel modes use normal scoring and multiplayer badges; completed signed-in bot duels count in the same overall profile win/loss/tie totals.

Run the client and isolated database checks from the repository:

```sh
node tests/quickmatch-bot-regression.cjs
node tests/bot-duel-sql-regression.cjs
```

The first needs Chrome and `playwright-core` (or `PLAYWRIGHT_CORE_PATH`); it uses only isolated browsers with simulated Realtime and blocked external HTTP. It tests the ten-second deadline, normal point and badge rewards, authenticated result retry with the same match ID, human matching, cancellation/restart, old-search and lost-commit handling, bot rematches, bonus catch-up and a narrow mobile layout. The second needs `@electric-sql/pglite` (or `PGLITE_PATH`) and tests the actual SQL migration and existing privacy-aware profile function in a fresh database with fictional accounts.

**Deployment order:** apply `supabase-bot-duels.sql` after the player-profile and chat/moderation account SQL and before deploying the new static client. The migration modifies only the existing overall duel tally, preserves profile privacy and human H2H, and adds an authenticated owner-only bot-result record endpoint. Each player's match ID is immutable and repeat submission is idempotent. Scores/round counts are bounded, and the server accepts at most 100 bot results per account in a rolling 24-hour period. Like existing live duels, scoring originates in the game client; the server validates bounds and ownership, not each individual formula action. If either older profile SQL file is reapplied, reapply this bot migration afterward to restore the aggregate. Guests retain local badges as before but cannot submit account duel stats.

## Dark component contrast

Run `node tests/dark-component-contrast-regression.cjs` with the same Chrome/Playwright setup. This verifies normal text contrast of at least 4.5:1 across the affected dark-mode surfaces: results and invites, profile and friend views, live chat, notification toasts, account settings and restrictions, moderation, support/feedback, and career input placeholders. It visits both light and dark layouts at 320, 390 and 1366 pixels using fictional fixtures and blocked network requests, and does not perform real account or moderation actions. Set `DARK_COMPONENT_QA_DIR` to an existing local directory to capture example dark-mode state screenshots.

## Multiplayer matchup reveal

Run `node tests/duel-intro-regression.cjs` with the same `PLAYWRIGHT_CORE_PATH` dependency. The local-only test exercises the real Quick Match entry point on a 320px dark/reduced-motion browser and paired 390px light / desktop dark browser clients. It verifies the existing ten-second bot fallback, five-second introductory countdown before the round and bot timers start, public profile avatar/country/level, hidden opponent stats, synchronized start, Round 2 synchronization, and Leave Match cleanup. Updated peers negotiate a shared timestamp; legacy cached clients can still match without the intro to avoid an unfair delayed round. The matchup never publishes a bot or private campaign statistics to player presence.


## Dedicated settings and player profile

Run `node tests/settings-regression.cjs` with Chrome and the same `PLAYWRIGHT_CORE_PATH`. It visits actual Settings buttons in isolated guest and mock signed-in browsers (320, 390, and 1366 widths in light/dark mode); verifies theme, motion, master sound, separate music and effects, automatic tutorials, Filo, guest restrictions, account/password access, privacy and notification saves, device persistence, responsive fit, and normal gameplay. All external HTTP and WebSocket traffic is blocked or mocked. The profile regression now enters the read-only player profile via the username and selects the Edit profile shortcut, preserving existing avatar, frame, title, country and privacy regression coverage. Settings does not enable telemetry on local previews. Web release notes are linked from About; the native bridge may expose `window.FFNativeSettings={version,checkForUpdates}` to enable the existing native updater without duplicating its implementation.
