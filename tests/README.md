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
