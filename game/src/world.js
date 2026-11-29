// TUMBLEWORKS world — scenes, challenges, tools, scoring, particles.
// Owns a Physics instance plus the game state the renderer and input read.
import { FIELD, GRAVITY, BOMB, SAND, PALETTE, STEP } from './config.js';
import { Physics, makeBody } from './physics.js';
import { makeRng } from './rng.js';

export const CHALLENGES = {
  tower: { name: 'Tower Takedown', goal: 'Wreck 70% of the tower', target: 0.7 },
  bridge: { name: 'Bridge Builder', goal: 'Roll the boulder across the gap', target: 1 },
  domino: { name: 'Domino Run', goal: 'Topple 80% of the dominoes', target: 0.8 },
  sandbox: { name: 'Free Play', goal: 'Build, break, rebuild — no timer', target: 0 },
};

export const TOOLS = [
  { id: 'grab', key: '1', name: 'Grab', hint: 'Drag bodies around' },
  { id: 'ball', key: '2', name: 'Ball', hint: 'Click to drop a ball' },
  { id: 'crate', key: '3', name: 'Crate', hint: 'Click to drop a crate' },
  { id: 'plank', key: '4', name: 'Plank', hint: 'Click to drop a plank' },
  { id: 'wheel', key: '5', name: 'Wheel', hint: 'Click to drop a wheel' },
  { id: 'spring', key: '6', name: 'Spring', hint: 'Click two bodies to link them' },
  { id: 'bomb', key: '7', name: 'Bomb', hint: 'Click to detonate' },
  { id: 'sand', key: '8', name: 'Sand', hint: 'Hold and drag to pour' },
  { id: 'erase', key: '9', name: 'Erase', hint: 'Click a body to remove it' },
];

const GROUND_TOP = FIELD.groundY;

function box(x, y, w, h, color, opts = {}) {
  return makeBody({ shape: 'box', x, y, w, h, color, ...opts });
}
function circle(x, y, r, color, opts = {}) {
  return makeBody({ shape: 'circle', x, y, r, color, ...opts });
}

export class World {
  constructor() {
    this.physics = new Physics();
    this.challenge = 'tower';
    this.rng = makeRng((Math.random() * 1e9) | 0);
    this.gravityDir = 1;
    this.wind = 0; // px/s^2, 0 = off
    this.slowMo = false;
    this.paused = false;
    this.time = 0;
    this.score = 0;
    this.best = 0;
    this.won = false;
    this.winShown = false;
    this.tool = 'grab';
    this.particles = [];
    this.confetti = [];
    this.shake = 0;
    this.grabbed = null;
    this.grabSpring = null;
    this.springFirst = null;
    this.sandGrains = 0;
    this.tracked = []; // {body, x, y, angle} initial poses for wreck scoring
    this.boulder = null;
    this.boulderStartX = 0;
    this.boulderTargetX = 0;
    this.dominoes = [];
    this.events = []; // {type, at} for sound hooks, consumed by main
    this.buildChallenge('tower');
  }

  // ---------- scene construction ----------

  clearAll() {
    this.physics = new Physics();
    this.particles = [];
    this.confetti = [];
    this.tracked = [];
    this.dominoes = [];
    this.boulder = null;
    this.grabbed = null;
    this.grabSpring = null;
    this.springFirst = null;
    this.sandGrains = 0;
    this.won = false;
    this.winShown = false;
    this.score = 0;
    this.shake = 0;
    // Bounds: floor, ceiling (gravity flips), side walls.
    const p = this.physics;
    p.add(box(FIELD.width / 2, GROUND_TOP + 30, FIELD.width + 200, 60, PALETTE.ground, { isStatic: true, kind: 'ground', fric: 0.9 }));
    p.add(box(FIELD.width / 2, -30, FIELD.width + 200, 60, PALETTE.ground, { isStatic: true, kind: 'ceiling', fric: 0.9 }));
    p.add(box(-30, FIELD.height / 2, 60, FIELD.height + 200, PALETTE.ground, { isStatic: true, kind: 'wall', fric: 0.9 }));
    p.add(box(FIELD.width + 30, FIELD.height / 2, 60, FIELD.height + 200, PALETTE.ground, { isStatic: true, kind: 'wall', fric: 0.9 }));
  }

  track(body) {
    this.tracked.push({ body, x: body.x, y: body.y, angle: body.angle });
    return body;
  }

  buildChallenge(id) {
    this.challenge = id;
    this.clearAll();
    const p = this.physics;
    if (id === 'tower') {
      // A red ball resting on the ground, and a crate tower to knock down.
      const ball = circle(256, GROUND_TOP - 18, 18, PALETTE.ball, { kind: 'ball', rest: 0.35, fric: 0.4 });
      p.add(ball);
      const cx = 840;
      for (let row = 0; row < 5; row++) {
        const y = GROUND_TOP - 22 - row * 44;
        const n = row < 2 ? 3 : row < 4 ? 2 : 1;
        for (let i = 0; i < n; i++) {
          const x = cx + (i - (n - 1) / 2) * 46;
          const shade = row % 2 ? '#e8a33d' : '#d18f2e';
          this.track(p.add(box(x, y, 44, 44, shade, { kind: 'crate', rest: 0.05, fric: 0.6 })));
        }
      }
      // A plank cap and a wheel on top for good measure.
      this.track(p.add(box(cx, GROUND_TOP - 22 - 5 * 44 - 7, 150, 14, PALETTE.plank, { kind: 'plank', rest: 0.1, fric: 0.6 })));
      // A wheel perched on the cap: decoration, not part of the wreck score.
      p.add(circle(cx, GROUND_TOP - 22 - 5 * 44 - 36, 22, PALETTE.wheel, { kind: 'wheel', rest: 0.3, fric: 0.35 }));
    } else if (id === 'bridge') {
      // Two floor segments with a real gap; planks span it at floor level,
      // their ends pinned to the lips with springs so the bridge sags but holds.
      this.physics.bodies = this.physics.bodies.filter((b) => b.kind !== 'ground');
      const gapL = 480, gapR = 800;
      p.add(box(gapL / 2, GROUND_TOP + 30, gapL, 60, PALETTE.ground, { isStatic: true, kind: 'ground', fric: 0.9 }));
      p.add(box((FIELD.width + gapR) / 2, GROUND_TOP + 30, FIELD.width - gapR, 60, PALETTE.ground, { isStatic: true, kind: 'ground', fric: 0.9 }));
      // Two long planks shingled across the gap, both level: the upper one
      // flush with the floor so the boulder can roll straight on, the lower
      // one a small step down in the middle. Each rests on a floor lip at
      // one end and on the other plank / the pier at the middle.
      const plankA = box(570, 670, 190, 12, PALETTE.plank, { kind: 'plank', rest: 0.1, fric: 0.7, density: 2.5 });
      const plankB = box(710, 682, 190, 12, PALETTE.plank, { kind: 'plank', rest: 0.1, fric: 0.7, density: 2.5 });
      p.add(plankA);
      p.add(plankB);
      // A stone pier under the lower plank: the middle of the bridge has no
      // support from the lips alone, so the planks fold like a closing
      // ruler without it.
      p.add(box(640, 701, 24, 26, PALETTE.ground, { isStatic: true, kind: 'pier', fric: 0.9 }));
      p.addSpring({ a: null, b: plankA, px: gapL, py: GROUND_TOP, bx: -95, rest: 8, k: 200, c: 12 });
      p.addSpring({ a: null, b: plankB, px: gapR, py: GROUND_TOP, bx: 95, rest: 13, k: 200, c: 12 });
      p.addSpring({ a: plankA, b: plankB, ax: 95, ay: 6, bx: -95, by: -6, rest: 50, k: 100, c: 12 });
      const boulder = circle(220, GROUND_TOP - 34, 34, '#8d99ae', { kind: 'boulder', rest: 0.25, fric: 0.5, density: 0.8 });
      p.add(boulder);
      this.boulder = boulder;
      this.boulderStartX = boulder.x;
      this.boulderTargetX = gapR + 140;
      // A couple of crates on the right floor as a landing prize.
      this.track(p.add(box(980, GROUND_TOP - 22, 44, 44, PALETTE.crate, { kind: 'crate', rest: 0.05, fric: 0.6 })));
      this.track(p.add(box(980, GROUND_TOP - 66, 44, 44, PALETTE.crate, { kind: 'crate', rest: 0.05, fric: 0.6 })));
    } else if (id === 'domino') {
      // A gentle arc of dominoes across the floor.
      const n = 16;
      for (let i = 0; i < n; i++) {
        const x = 180 + i * 62;
        const y = GROUND_TOP - 30;
        const d = box(x, y, 14, 60, i % 2 ? '#4fc3f7' : '#e5534b', { kind: 'domino', rest: 0.05, fric: 0.5 });
        d.x0 = x;
        p.add(d);
        this.dominoes.push(d);
        this.track(d);
      }
      // The pusher ball, parked to the left.
      p.add(circle(90, GROUND_TOP - 18, 18, PALETTE.ball, { kind: 'ball', rest: 0.35, fric: 0.4 }));
    } else {
      // Free Play: a crate pyramid and a sand dune starter.
      const base = 3;
      for (let row = 0; row < base; row++) {
        const y = GROUND_TOP - 22 - row * 44;
        const n = base - row;
        for (let i = 0; i < n; i++) {
          const x = 640 + (i - (n - 1) / 2) * 46;
          this.track(p.add(box(x, y, 44, 44, row % 2 ? '#e8a33d' : '#d18f2e', { kind: 'crate', rest: 0.05, fric: 0.6 })));
        }
      }
      // A sand dune, stacked in rows so it settles as a real mound.
      const duneRows = [20, 17, 14, 11, 8, 5];
      duneRows.forEach((count, r) => {
        for (let j = 0; j < count; j++) {
          const x = 240 + (j - (count - 1) / 2) * 7.5;
          const y = GROUND_TOP - 4 - r * 6.5;
          this.pourGrain(x, y, true);
        }
      });
      p.add(circle(1000, GROUND_TOP - 200, 26, PALETTE.wheel, { kind: 'wheel', rest: 0.3, fric: 0.15 }));
    }
  }

  reset() { this.buildChallenge(this.challenge); }

  // ---------- wreck / progress / score ----------

  /** Fraction of tracked bodies knocked out of their starting pose. */
  wreckFraction() {
    if (this.challenge === 'bridge' && this.boulder) {
      const t = (this.boulder.x - this.boulderStartX) / (this.boulderTargetX - this.boulderStartX);
      return Math.max(0, Math.min(1, t));
    }
    if (this.challenge === 'domino' && this.dominoes.length) {
      let down = 0;
      for (const d of this.dominoes) {
        if (d.removed || Math.abs(d.angle) > 0.55 || Math.abs(d.x - d.x0) > 40) down++;
      }
      return down / this.dominoes.length;
    }
    if (!this.tracked.length) return 0;
    let wrecked = 0;
    for (const t of this.tracked) {
      if (t.body.removed) { wrecked++; continue; }
      const moved = Math.hypot(t.body.x - t.x, t.body.y - t.y);
      const turned = Math.abs(t.body.angle - t.angle);
      if (moved > 45 || turned > 0.55) wrecked++;
    }
    return wrecked / this.tracked.length;
  }

  step(dt) {
    if (this.paused) return;
    const scale = this.slowMo ? 0.35 : 1;
    const sub = dt * scale;
    this.physics.step(sub, GRAVITY * this.gravityDir, this.wind);
    this.time += sub;
    // Grab spring follows the pointer.
    if (this.grabSpring && this.grabbed) {
      this.grabSpring.qx = this.grabSpring.mx;
      this.grabSpring.qy = this.grabSpring.my;
    }
    // Particles.
    for (const pt of this.particles) {
      pt.life -= dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 500 * dt;
    }
    this.particles = this.particles.filter((pt) => pt.life > 0);
    for (const c of this.confetti) {
      c.life -= dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.vy += 320 * dt;
      c.rot += c.vr * dt;
    }
    this.confetti = this.confetti.filter((c) => c.life > 0);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 26);
    // Score follows progress; win check.
    const w = this.wreckFraction();
    const target = CHALLENGES[this.challenge].target;
    this.score = Math.max(this.score, Math.round(w * 1000) + (this.challenge === 'domino' ? Math.round(w * 16) * 25 : 0));
    if (target > 0 && !this.won && w >= target) this.win();
  }

  win() {
    this.won = true;
    this.winShown = true;
    this.best = Math.max(this.best, this.score);
    this.events.push({ type: 'win' });
    for (let i = 0; i < 130; i++) {
      const colors = ['#ffd166', '#e5534b', '#4fc3f7', '#9be15d', '#f2c94c'];
      this.confetti.push({
        x: 200 + Math.random() * 880, y: -20 - Math.random() * 120,
        vx: (Math.random() - 0.5) * 160, vy: 60 + Math.random() * 120,
        rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 9,
        w: 6 + Math.random() * 7, h: 4 + Math.random() * 5,
        color: colors[i % colors.length], life: 3.5 + Math.random(),
      });
    }
  }

  // ---------- tools ----------

  bodyAt(x, y) {
    let best = null, bestD = 36;
    for (const b of this.physics.bodies) {
      if (b.isStatic || b.removed) continue;
      const d = Math.hypot(b.x - x, b.y - y);
      const reach = b.shape === 'circle' ? b.r + 12 : Math.max(b.w, b.h) * 0.62;
      if (d < reach + 14 && d < bestD + reach) { best = b; bestD = d; }
    }
    return best;
  }

  spawn(kind, x, y) {
    const p = this.physics;
    let b = null;
    if (kind === 'ball') b = circle(x, y, 18, PALETTE.ball, { kind: 'ball', rest: 0.35, fric: 0.4 });
    else if (kind === 'crate') b = box(x, y, 44, 44, PALETTE.crate, { kind: 'crate', rest: 0.05, fric: 0.6 });
    else if (kind === 'plank') b = box(x, y, 110, 14, PALETTE.plank, { kind: 'plank', rest: 0.1, fric: 0.6 });
    else if (kind === 'wheel') b = circle(x, y, 26, PALETTE.wheel, { kind: 'wheel', rest: 0.3, fric: 0.12 });
    if (!b) return null;
    p.add(b);
    this.events.push({ type: 'spawn' });
    return b;
  }

  pourGrain(x, y, quiet = false) {
    if (this.sandGrains >= SAND.maxGrains) return null;
    const g = makeBody({
      shape: 'circle', x: x + (Math.random() - 0.5) * 6, y: y + (Math.random() - 0.5) * 4,
      r: SAND.radius, color: PALETTE.sand, kind: 'sand', sand: true,
      rest: 0, fric: 0.8, density: 0.35,
    });
    this.physics.add(g);
    this.sandGrains++;
    if (!quiet) this.events.push({ type: 'pour' });
    return g;
  }

  explode(x, y) {
    this.events.push({ type: 'bomb' });
    this.shake = 14;
    const p = this.physics;
    for (const b of p.bodies) {
      if (b.isStatic || b.removed) continue;
      const dx = b.x - x, dy = b.y - y;
      const d = Math.hypot(dx, dy);
      if (d > BOMB.radius) continue;
      const f = 1 - d / BOMB.radius;
      const nx = d > 1 ? dx / d : 0, ny = d > 1 ? dy / d : -1;
      p.wake(b);
      b.vx += nx * BOMB.impulse * f;
      b.vy += (ny * BOMB.impulse - 160) * f;
      b.av += (Math.random() - 0.5) * 9 * f;
    }
    for (let i = 0; i < 26; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 120 + Math.random() * 420;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80,
        life: 0.45 + Math.random() * 0.5, size: 2 + Math.random() * 4,
        color: ['#ff9f1c', '#ff5d3b', '#ffd166', '#7a7f8a'][i % 4],
      });
    }
    // Grains caught in the blast are blown away too.
    for (const b of p.bodies) {
      if (!b.sand || b.removed) continue;
      const d = Math.hypot(b.x - x, b.y - y);
      if (d < BOMB.radius * 0.7) { b.removed = true; this.sandGrains--; }
    }
  }

  grabStart(x, y) {
    const b = this.bodyAt(x, y);
    if (!b) return false;
    this.grabbed = b;
    this.physics.wake(b);
    // A stiff spring from the body to the pointer (anchor = body centre).
    this.grabSpring = { a: b, b: null, qx: x, qy: y, mx: x, my: y, rest: 0, k: 90, c: 14 };
    this.physics.addSpring(this.grabSpring);
    return true;
  }

  grabMove(x, y) {
    if (this.grabSpring) { this.grabSpring.mx = x; this.grabSpring.my = y; }
  }

  grabEnd() {
    if (this.grabSpring) this.grabSpring.removed = true;
    this.grabSpring = null;
    this.grabbed = null;
  }

  springClick(x, y) {
    const b = this.bodyAt(x, y);
    if (!this.springFirst) {
      this.springFirst = b ? { body: b } : { x, y };
      this.events.push({ type: 'spring-pick' });
      return;
    }
    const first = this.springFirst;
    this.springFirst = null;
    const aBody = first.body || null;
    const bBody = b || null;
    if (!aBody && !bBody) return;
    const s = {
      a: aBody, b: bBody,
      px: first.x, py: first.y,
      qx: bBody ? 0 : x, qy: bBody ? 0 : y,
      rest: 60, k: 26, c: 5,
    };
    // Rest length = current distance between the two anchors.
    const ax = aBody ? aBody.x : first.x, ay = aBody ? aBody.y : first.y;
    const bx = bBody ? bBody.x : x, by = bBody ? bBody.y : y;
    s.rest = Math.max(30, Math.hypot(bx - ax, by - ay));
    this.physics.addSpring(s);
    this.events.push({ type: 'spring' });
  }

  eraseAt(x, y) {
    const b = this.bodyAt(x, y);
    if (!b) return false;
    b.removed = true;
    if (b.sand) this.sandGrains--;
    this.events.push({ type: 'erase' });
    return true;
  }

  toggleGravity() {
    this.gravityDir *= -1;
    this.physics.wakeAll();
    this.events.push({ type: 'flip' });
  }

  toggleWind() {
    this.wind = this.wind === 0 ? 260 : 0;
    this.events.push({ type: 'wind' });
  }

  toggleSlowMo() { this.slowMo = !this.slowMo; }
  togglePause() { this.paused = !this.paused; }

  bodyCount() { return this.physics.bodies.filter((b) => !b.removed && !b.isStatic).length; }
  firstBall() {
    return this.physics.bodies.find((b) => !b.removed && b.kind === 'ball');
  }
  maxSpeed() {
    let m = 0;
    for (const b of this.physics.bodies) {
      if (b.isStatic || b.removed) continue;
      m = Math.max(m, Math.hypot(b.vx, b.vy));
    }
    return m;
  }
}

export { STEP };
