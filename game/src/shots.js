// Deterministic screenshot scenes behind ?shot=tower|bridge|domino|sandbox.
// Each one builds its challenge from a fixed seed, then plays the real rules
// forward a fixed number of steps with a scripted push, so the frame is what
// a short game really looks like — and the same seed always gives the same
// frame. Called once at boot, before the first render.
import { STEP } from './config.js';
import { makeRng } from './rng.js';

function run(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i++) world.step(STEP);
}

/** Stage `name` on `world` and return nothing; the game loop takes it from there. */
export function stageShot(name, world, seed) {
  world.rng = makeRng(seed || 1);
  const id = ['tower', 'bridge', 'domino', 'sandbox'].includes(name) ? name : 'tower';
  world.buildChallenge(id);
  if (id === 'tower') {
    // A ball launched at the tower, caught mid-collapse.
    const ball = world.spawn('ball', 300, 300);
    if (ball) { ball.vx = 620; ball.vy = -60; }
    run(world, 0.55);
    world.explode(840, 520);
    run(world, 0.75);
  } else if (id === 'bridge') {
    // The boulder shoved across, caught mid-gap on the sagging planks:
    // start it at the gap's edge already rolling so the frame is mid-crossing.
    if (world.boulder) {
      world.boulder.x = 470;
      world.boulder.y = 630;
      world.boulder.vx = 200;
      world.boulder.vy = 0;
    }
    run(world, 0.85);
  } else if (id === 'domino') {
    // The first domino tipped, the wave half-way down the row.
    const first = world.dominoes[0];
    if (first) { first.av = 3.2; first.angle = 0.12; }
    run(world, 0.85);
  } else {
    // Free play: a ball dropped onto the pyramid, sand mid-pour.
    const ball = world.spawn('ball', 640, 260);
    if (ball) { ball.vx = 40; }
    for (let i = 0; i < 26; i++) world.pourGrain(950 + (i % 7) * 3, 300);
    run(world, 0.7);
  }
}
