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
