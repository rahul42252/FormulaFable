# Duel regression checks

These browser checks exercise both multiplayer modes with two isolated guest clients and a simulated Realtime server. The server deliberately drops a round claim and advance event and enforces a five-presence-call rolling 30-second limit. No production requests or player records are created.

Requires Node.js, a local Chrome installation and `playwright-core` available via Node resolution (or set `PLAYWRIGHT_CORE_PATH` to an installed copy).

Run from the repository:

```sh
node tests/duel-regression.cjs . first_wins drop
node tests/duel-regression.cjs . bonus_race drop
```

The tests assert both clients reach match results, winners and scores agree, and no presence quota violations occur.
