# How it works

The game is TypeScript drawn on a canvas and built with Vite. It has no server, database or tracking. Best scores are kept in the player's own browser.

| File | Job |
|---|---|
| `src/sim.ts` | Rules: movement, gaps, scoring and crashes. No drawing. |
| `src/render.ts` | Draws everything |
| `src/audio.ts` | Music speed, bass and sound effects |
| `src/main.ts` | Taps, pausing, score card and sharing |
| `src/loop.ts` | Keeps game speed the same on every screen |
| `src/challenge.ts` | Reads and writes challenge links |
| `src/store.ts` | Best score and sound setting |
| `src/config.ts` | Name, faces, jokes and music speeds |
| `scripts/build-assets.mjs` | Turns pictures into game-ready images |
| `tests/` | Rules, fairness and link tests |

## Difficulty

These change gradually from 0 to 40 points, then stay put. Distances are in game units; the world is 720 units tall.

| | At 0 points | From 40 points |
|---|---|---|
| Speed (units per second) | 190 | 245 |
| Gap height | 230 | 188 |

Each gap is placed within reach of the last one, and steep drops are limited because they felt unfair. The numbers are at the top of `src/sim.ts`. Changing them, or the number of buildings, changes the course in challenge links already sent.

## Smoothness

The rules run 120 times a second whatever the screen's refresh rate, and drawing fills in between steps. On a slow phone the game lowers its resolution between runs if that helps.
