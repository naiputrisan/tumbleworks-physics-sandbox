# tumbleworks-physics-sandbox

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/naiputrisan/tumbleworks-physics-sandbox/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/naiputrisan/tumbleworks-physics-sandbox/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

TUMBLEWORKS — a 2D physics sandbox game built for the make.fun bounty
[best-physics-sandbox-game-20261129-0300](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300).
Build it, break it, rebuild it better: a custom rigid-body engine from scratch
(vanilla JS, no libraries) with SAT contacts, warm-started impulses and sleep.

## Run it

```sh
node serve.ts
# open http://localhost:8081
```

Or serve `game/` with any static HTTP server and open `game/index.html`.

## Play

Nine tools (keys 1–9): **Grab, Ball, Crate, Plank, Wheel, Spring, Bomb, Sand,
Erase**. Drag bodies with Grab to throw them. Springs link two bodies — or a
body to a point in space. **G** flips gravity, **W** toggles wind, **S** is
slow-mo, **Space** pauses, **R** resets, **C** rebuilds the scene.

Four challenges:

- **Tower Takedown** — wreck 70% of the crate tower.
- **Bridge Builder** — roll the boulder across the gap on a sagging plank bridge.
- **Domino Run** — topple 80% of the dominoes.
- **Free Play** — a crate pyramid, a sand dune, and no timer.

Wreck meter, score, best score, a win card with confetti, and WebAudio synth
sound effects (no audio files). Screenshot presets are deterministic:
`?shot=tower|bridge|domino|sandbox&seed=1` replays the same scene every time.

## How it works

- `game/src/physics.js` — the engine: circles and boxes, uniform-grid
  broadphase, SAT narrowphase, sequential impulses (12 iterations, warm
  starting, friction on iteration 0 only, normal snap 0.3), sleep.
- `game/src/world.js` — scenes, challenges, tools, wreck scoring, particles.
- `game/src/render.js` — Canvas 2D drawing.
- `game/src/input.js` — mouse and keyboard.
- `game/src/audio.js` — WebAudio synth SFX.
- `game/src/shots.js` — deterministic screenshot scenes.
- `game/src/config.js` — every tuning number in one place.
- `main.ts` — hands the game in with the kit's `buildDossier`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=nai-putri&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
