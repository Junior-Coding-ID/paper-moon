# PAPER MOON — The Last Courier

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/Junior-Coding-ID/paper-moon/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/Junior-Coding-ID/paper-moon/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A paper boat carries the Moon Seal through three floors of ink-blue canals
folded into a sheet of cream paper — and something black and violet is
hunting it through the fog.

![Floor 2, seal aboard, eel astern](screenshots/1-floor2-seal-aboard.jpg)

## The maze is the lock

Every floor is a **perfect maze** (a spanning tree over a 19×11 grid):
exactly one canal route joins the launch dock to the Moon Dock. The
**Moon Seal** waits at 35% of that unique route and the locked **Moon
Gate** stands at 72% of it, so the gate cannot even be reached — let
alone crossed — before the seal is aboard. The ordering is a property of
the graph, not a scripted check, and the test suite proves it for
100 seeds × 3 floors.

## How to play

- **WASD / arrow keys** — sail cell to cell (hold to keep sailing,
  reverse instantly).
- **Click a canal** — chart a golden course there; the boat follows it.
  Charting through the sealed gate tells you why it won't.
- **SPACE** (or click the pulse meter) — **Lantern Pulse**: lifts the
  parchment fog in a wide radius for 2.5 s and stuns the Ink Eel for
  1.2 s if it is close. Costs 25 points, 6 s cooldown.
- **R** — restart the run.

## The hunt

The **Ink Eel** nests far from both objectives and hunts by canal
distance: inside 6 cells it takes the shortest route to you, rears back
(red ring — move!), then lunges. It swims faster every floor
(2.2 → 2.7 → 3.2 cells/s against your 4.2), slips through the locked
gate because ink does not respect locks, and costs you one of 3 lives on
contact. Clearing a floor restores a life, up to 3.

Fog is bright parchment, never darkness: explored canals stay dimly
charted on the sheet and on the HUD minimap.

## Scoring

| | |
|---|---|
| Floor crossed | +1000 |
| Moon Seal carried | +250 |
| Lantern pulse | −25 |
| Step sailed | −2 |
| Second on the canal | −1 |
| Life remaining at victory | +300 |

## Run it

Static files, no build, no libraries, no network:

```sh
node serve.ts        # then open http://localhost:8080
```

`?seed=<n>` replays a specific run; `?stage=1..4` poses the four
screenshot beats (real game states, frozen for a deterministic shot).

## Tests

```sh
node tests/sim.mjs
```

Imports the same `game/src/maze.js` the browser uses and proves for
100 seeds × 3 floors: perfect-maze structure, dock-is-farthest,
seal-before-gate, the lock holding without the seal, deterministic
generation — then sails a bot through all 100 full three-floor runs
against a hunting eel under the game's exact speeds and rules.

## Layout

- `game/index.html` — the page (canvas + screen-reader status line)
- `game/src/maze.js` — pure seeded maze logic (shared with the tests)
- `game/src/main.js` — game state, input, eel brain, staged shots
- `game/src/render.js` — every drawn thing: paper, canals, boat, eel,
  seal, gate, fog, HUD (canvas paths only, no assets)
- `main.ts`, `serve.ts`, `vendor/makefun-game.ts` — make.fun kit plumbing
- `screenshots/` — four staged beats, see `shots.json`

MIT licensed.
