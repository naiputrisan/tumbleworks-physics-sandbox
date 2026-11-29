// TUMBLEWORKS physics — a small custom rigid-body engine, vanilla JS, no
// libraries. Circles and boxes, SAT contacts, sequential impulses with warm
// starting, a uniform-grid broadphase, and sleep. Settled numbers live in
// config.js (SOLVER): 12 iterations, warm starting on, friction on iteration
// 0 only, normal snap 0.3.
import { SOLVER } from './config.js';

let nextId = 1;

/** Make a body. opts: shape 'circle'|'box', x, y, angle, r, w, h, density,
 *  rest (restitution), fric, isStatic, kind, color, sand. */
export function makeBody(opts) {
  const b = {
    id: nextId++,
    kind: opts.kind || 'body',
    shape: opts.shape,
    x: opts.x, y: opts.y, angle: opts.angle || 0,
    vx: 0, vy: 0, av: 0,
    r: opts.r || 0, w: opts.w || 0, h: opts.h || 0,
    rest: opts.rest ?? 0.2,
    fric: opts.fric ?? 0.5,
    isStatic: !!opts.isStatic,
    sand: !!opts.sand,
    color: opts.color || '#888',
    sleeping: false, sleepCount: 0,
    removed: false,
  };
  const density = opts.density ?? 1;
  if (b.isStatic) {
    b.invMass = 0; b.invI = 0;
  } else if (b.shape === 'circle') {
    const m = density * Math.PI * b.r * b.r;
    b.invMass = 1 / m;
    b.invI = 1 / (0.5 * m * b.r * b.r);
  } else {
    const m = density * b.w * b.h;
    b.invMass = 1 / m;
    b.invI = 1 / (m * (b.w * b.w + b.h * b.h) / 12);
  }
  return b;
}

function bodyAABB(b) {
  if (b.shape === 'circle') return { x0: b.x - b.r, y0: b.y - b.r, x1: b.x + b.r, y1: b.y + b.r };
  const c = Math.abs(Math.cos(b.angle)), s = Math.abs(Math.sin(b.angle));
  const hx = (b.w * c + b.h * s) / 2, hy = (b.w * s + b.h * c) / 2;
  return { x0: b.x - hx, y0: b.y - hy, x1: b.x + hx, y1: b.y + hy };
}

function boxVerts(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const hw = b.w / 2, hh = b.h / 2;
  const corners = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  return corners.map(([lx, ly]) => ({
    x: b.x + lx * c - ly * s,
    y: b.y + lx * s + ly * c,
  }));
}

function toLocal(b, px, py) {
  const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
  const dx = px - b.x, dy = py - b.y;
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

function fromLocal(b, lx, ly) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  return { x: b.x + lx * c - ly * s, y: b.y + lx * s + ly * c };
}

function pointInBox(b, px, py) {
  const l = toLocal(b, px, py);
  return Math.abs(l.x) <= b.w / 2 && Math.abs(l.y) <= b.h / 2;
}

const cross = (ax, ay, bx, by) => ax * by - ay * bx;

/** Detect contacts between two bodies; returns an array of contact points. */
function collide(a, b) {
  const out = [];
  if (a.shape === 'circle' && b.shape === 'circle') {
    const dx = b.x - a.x, dy = b.y - a.y;
    const d2 = dx * dx + dy * dy, rr = a.r + b.r;
    if (d2 >= rr * rr || d2 === 0) return out;
    const d = Math.sqrt(d2);
    out.push({ px: a.x + dx * 0.5, py: a.y + dy * 0.5, nx: dx / d, ny: dy / d, pen: rr - d });
    return out;
  }
  if (a.shape === 'circle' && b.shape === 'box') {
    // collideCircleBox returns the box->circle direction; the contact normal
    // must point from a (circle) to b (box), so negate.
    const found = collideCircleBox(a, b, []);
    for (const c of found) { c.nx = -c.nx; c.ny = -c.ny; out.push(c); }
    return out;
  }
  if (a.shape === 'box' && b.shape === 'circle') {
    // collideCircleBox(b, a) already returns the a->b direction (box->circle).
    return collideCircleBox(b, a, out);
  }
  // box-box: the contact normal is the SAT axis of least penetration (the
  // direction the boxes actually separate along); the contact points are the
  // vertices of each box found inside the other. A vertex-only normal is
  // wrong here: a vertex sitting exactly on a side edge reports the side
  // axis as shallowest, so a stack of crates gets horizontal normals and
  // no vertical support at all.
  const sat = satAxis(a, b);
  if (!sat) return out;
  const pts = [];
  for (const v of boxVerts(a)) if (pointInBox(b, v.x, v.y)) pts.push(v);
  for (const v of boxVerts(b)) if (pointInBox(a, v.x, v.y)) pts.push(v);
  if (pts.length === 0) pts.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  for (const p of pts) out.push({ px: p.x, py: p.y, nx: sat.nx, ny: sat.ny, pen: sat.pen });
  return out;
}

/** Least-penetration SAT axis between two boxes, pointing from a to b
 * (null when separated by more than a hair — exactly-touching counts). */
function satAxis(a, b) {
  const axes = [];
  for (const body of [a, b]) {
    const c = Math.cos(body.angle), s = Math.sin(body.angle);
    axes.push([c, s], [-s, c]);
  }
  let best = null;
  for (const [ax, ay] of axes) {
    const pa = projectBox(a, ax, ay), pb = projectBox(b, ax, ay);
    const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
    if (overlap < -0.1) return null;
    if (!best || overlap < best.overlap) best = { overlap: Math.max(0, overlap), ax, ay };
  }
  let { ax, ay } = best;
  if ((b.x - a.x) * ax + (b.y - a.y) * ay < 0) { ax = -ax; ay = -ay; }
  return { nx: ax, ny: ay, pen: best.overlap };
}

function projectBox(b, ax, ay) {
  let min = Infinity, max = -Infinity;
  for (const v of boxVerts(b)) {
    const d = v.x * ax + v.y * ay;
    if (d < min) min = d;
    if (d > max) max = d;
  }
  return { min, max };
}

function collideCircleBox(circle, box, out) {
  const l = toLocal(box, circle.x, circle.y);
  const cx = Math.max(-box.w / 2, Math.min(box.w / 2, l.x));
  const cy = Math.max(-box.h / 2, Math.min(box.h / 2, l.y));
  const closest = fromLocal(box, cx, cy);
  const dx = circle.x - closest.x, dy = circle.y - closest.y;
  const d2 = dx * dx + dy * dy;
  if (d2 >= circle.r * circle.r) {
    // Centre inside the box: push out along the shallowest axis; the
    // contact normal points from the circle to the box.
    if (d2 > 0.0001) return out;
    const l = toLocal(box, circle.x, circle.y);
    const dx = box.w / 2 - Math.abs(l.x), dy = box.h / 2 - Math.abs(l.y);
    if (dx < 0 || dy < 0) return out;
    let nx, ny;
    if (dx < dy) { const p = fromLocal(box, Math.sign(l.x) || 1, 0); nx = p.x - box.x; ny = p.y - box.y; }
    else { const p = fromLocal(box, 0, Math.sign(l.y) || 1); nx = p.x - box.x; ny = p.y - box.y; }
    const len = Math.hypot(nx, ny) || 1;
    out.push({ px: closest.x, py: closest.y, nx: -nx / len, ny: -ny / len, pen: circle.r + Math.min(dx, dy) });
    return out;
  }
  const d = Math.sqrt(d2) || 0.0001;
  out.push({ px: closest.x, py: closest.y, nx: dx / d, ny: dy / d, pen: circle.r - d });
  return out;
}

export class Physics {
  constructor() {
    this.bodies = [];
    this.springs = [];
    /** Warm-start cache: pair key -> [{px, py, jn, jt}]. */
    this.warm = new Map();
  }

  add(body) { this.bodies.push(body); return body; }
  remove(body) { body.removed = true; }
  addSpring(s) { this.springs.push(s); return s; }

  wake(body) {
    if (!body) return;
    body.sleeping = false;
    body.sleepCount = 0;
  }

  wakeAll() { for (const b of this.bodies) this.wake(b); }

  step(dt, gravityY, wind) {
    const bodies = this.bodies.filter((b) => !b.removed);
    this.bodies = bodies;

    // --- forces ---
    for (const b of bodies) {
      if (b.isStatic || b.sleeping) continue;
      b.vy += gravityY * dt;
      if (wind) b.vx += wind * dt;
      b.vx *= 0.9995; b.vy *= 0.9995; b.av *= 0.995;
    }
    // Springs as mass-weighted accelerations, applied at their anchor
    // points (so a spring pinned to a plank's end resists rotation about
    // the plank's centre — a centre-only force cannot). The pair's relative
    // acceleration along the spring axis is k*stretch + c*closing-speed,
    // split by inverse mass so a static anchor takes none of it.
    for (const s of this.springs) {
      if (s.removed) continue;
      const a = s.a, b = s.b;
      // Anchor points in world space: offsets are body-local, rotated by
      // the body's angle; a null body means a fixed world point.
      const aPt = anchorPoint(a, s.ax || 0, s.ay || 0, s.px, s.py);
      const bPt = anchorPoint(b, s.bx || 0, s.by || 0, s.qx, s.qy);
      const dx = bPt.x - aPt.x, dy = bPt.y - aPt.y;
      const d = Math.hypot(dx, dy) || 0.0001;
      const nx = dx / d, ny = dy / d;
      const invA = a && !a.isStatic ? a.invMass : 0;
      const invB = b && !b.isStatic ? b.invMass : 0;
      const totalInv = invA + invB;
      if (totalInv === 0) continue;
      // Anchor-point velocities, including the bodies' spin.
      const va = anchorVelocity(a, aPt);
      const vb = anchorVelocity(b, bPt);
      const relV = (vb.x - va.x) * nx + (vb.y - va.y) * ny;
      // The pair's relative acceleration along the spring axis: positive when
      // stretched or separating, pulling a toward b and b toward a.
      const acc = s.k * (d - s.rest) + s.c * relV;
      const f = acc / totalInv; // force magnitude; a is pulled toward b
      if (a && invA) {
        this.wake(a);
        a.vx += f * nx * invA * dt;
        a.vy += f * ny * invA * dt;
        a.av += a.invI * cross(aPt.x - a.x, aPt.y - a.y, f * nx, f * ny) * dt;
      }
      if (b && invB) {
        this.wake(b);
        b.vx -= f * nx * invB * dt;
        b.vy -= f * ny * invB * dt;
        b.av -= b.invI * cross(bPt.x - b.x, bPt.y - b.y, f * nx, f * ny) * dt;
      }
    }

    // --- broadphase: uniform grid ---
    const CELL = 90;
    const grid = new Map();
    const key = (cx, cy) => cx + ':' + cy;
    for (const b of bodies) {
      const bb = bodyAABB(b);
      const x0 = Math.floor(bb.x0 / CELL), x1 = Math.floor(bb.x1 / CELL);
      const y0 = Math.floor(bb.y0 / CELL), y1 = Math.floor(bb.y1 / CELL);
      for (let cx = x0; cx <= x1; cx++) {
        for (let cy = y0; cy <= y1; cy++) {
          const k = key(cx, cy);
          let cell = grid.get(k);
          if (!cell) { cell = []; grid.set(k, cell); }
          cell.push(b);
        }
      }
    }
    const pairSet = new Set();
    const pairs = [];
    for (const cell of grid.values()) {
      for (let i = 0; i < cell.length; i++) {
        for (let j = i + 1; j < cell.length; j++) {
          const a = cell[i], b = cell[j];
          if (a.isStatic && b.isStatic) continue;
          if (a.sleeping && b.sleeping) continue;
          const pk = a.id < b.id ? a.id + '_' + b.id : b.id + '_' + a.id;
          if (pairSet.has(pk)) continue;
          pairSet.add(pk);
          pairs.push([a, b]);
        }
      }
    }

    // --- narrowphase + warm-start matching ---
    const contacts = [];
    const seenPairs = new Set();
    for (const [a, b] of pairs) {
      const found = collide(a, b);
      if (!found.length) continue;
      const pk = a.id < b.id ? a.id + '_' + b.id : b.id + '_' + a.id;
      seenPairs.add(pk);
      const prev = SOLVER.warmStarting ? (this.warm.get(pk) || []) : [];
      for (const c of found) {
        let jn = 0, jt = 0;
        let best = null, bestD = 12 * 12;
        for (const p of prev) {
          const dx = p.px - c.px, dy = p.py - c.py, d2 = dx * dx + dy * dy;
          if (d2 < bestD) { bestD = d2; best = p; }
        }
        if (best) { jn = best.jn; jt = best.jt; }
        const rest = Math.min(a.rest, b.rest);
        // Relative normal speed at detection; bounce only above the snap.
        const raX = c.px - a.x, raY = c.py - a.y;
        const rbX = c.px - b.x, rbY = c.py - b.y;
        const vrelX = (b.vx - b.av * rbY) - (a.vx - a.av * raY);
        const vrelY = (b.vy + b.av * rbX) - (a.vy + a.av * raX);
        const vn = vrelX * c.nx + vrelY * c.ny;
        const bounce = vn < -SOLVER.normalSnap ? -rest * vn : 0;
        contacts.push({
          a, b, px: c.px, py: c.py, nx: c.nx, ny: c.ny, pen: c.pen,
          jn, jt, bounce,
          mu: Math.sqrt(a.fric * b.fric),
          raX, raY, rbX, rbY,
        });
      }
    }
    // Prune the warm cache to pairs still touching.
    for (const pk of [...this.warm.keys()]) if (!seenPairs.has(pk)) this.warm.delete(pk);

    // --- apply warm-start impulses ---
    for (const c of contacts) {
      if (c.jn === 0 && c.jt === 0) continue;
      applyImpulse(c, c.jn, c.nx, c.ny);
      applyImpulse(c, c.jt, -c.ny, c.nx);
    }

    // --- sequential impulses ---
    for (let iter = 0; iter < SOLVER.iterations; iter++) {
      for (const c of contacts) {
        const kn = effectiveMass(c, c.nx, c.ny);
        if (kn <= 0) continue;
        const vrel = relativeVelocity(c);
        const vn = vrel.x * c.nx + vrel.y * c.ny;
        const bias = (SOLVER.baumgarte / dt) * Math.max(0, c.pen - SOLVER.slop) + c.bounce;
        let lambda = (bias - vn) / kn;
        const oldJn = c.jn;
        c.jn = Math.max(0, oldJn + lambda);
        lambda = c.jn - oldJn;
        applyImpulse(c, lambda, c.nx, c.ny);
        // Friction, iteration 0 only (settled tuning).
        if (iter === SOLVER.frictionIteration) {
          const kt = effectiveMass(c, -c.ny, c.nx);
          if (kt > 0) {
            const vrel2 = relativeVelocity(c);
            const vt = vrel2.x * -c.ny + vrel2.y * c.nx;
            let lambdaT = -vt / kt;
            const maxF = c.mu * c.jn;
            const oldJt = c.jt;
            c.jt = Math.max(-maxF, Math.min(maxF, oldJt + lambdaT));
            lambdaT = c.jt - oldJt;
            applyImpulse(c, lambdaT, -c.ny, c.nx);
          }
        }
      }
    }

    // --- store warm-start state ---
    const nextWarm = new Map();
    for (const c of contacts) {
      const pk = c.a.id < c.b.id ? c.a.id + '_' + c.b.id : c.b.id + '_' + c.a.id;
      let list = nextWarm.get(pk);
      if (!list) { list = []; nextWarm.set(pk, list); }
      list.push({ px: c.px, py: c.py, jn: c.jn, jt: c.jt });
    }
    this.warm = nextWarm;

    // --- integrate ---
    for (const b of bodies) {
      if (b.isStatic || b.sleeping) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.angle += b.av * dt;
      const speed2 = b.vx * b.vx + b.vy * b.vy;
      if (speed2 < SOLVER.sleepSpeed * SOLVER.sleepSpeed && Math.abs(b.av) < 0.15) {
        b.sleepCount++;
        if (b.sleepCount > SOLVER.sleepFrames) {
          b.sleeping = true; b.vx = 0; b.vy = 0; b.av = 0;
        }
      } else {
        b.sleepCount = 0;
      }
    }
  }
}

function relativeVelocity(c) {
  const { a, b } = c;
  const vax = a.vx - a.av * c.raY, vay = a.vy + a.av * c.raX;
  const vbx = b.vx - b.av * c.rbY, vby = b.vy + b.av * c.rbX;
  return { x: vbx - vax, y: vby - vay };
}

/** World position of a spring anchor: a body-local offset rotated by the
 * body's angle, or a fixed world point when there is no body. */
function anchorPoint(body, lx, ly, px, py) {
  if (!body) return { x: px, y: py };
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

/** Velocity of a spring anchor point, including the body's spin. */
function anchorVelocity(body, pt) {
  if (!body || body.isStatic) return { x: 0, y: 0 };
  const rx = pt.x - body.x, ry = pt.y - body.y;
  return { x: body.vx - body.av * ry, y: body.vy + body.av * rx };
}

function effectiveMass(c, nx, ny) {
  const { a, b } = c;
  const raCn = cross(c.raX, c.raY, nx, ny);
  const rbCn = cross(c.rbX, c.rbY, nx, ny);
  return a.invMass + b.invMass + a.invI * raCn * raCn + b.invI * rbCn * rbCn;
}

function applyImpulse(c, lambda, nx, ny) {
  const { a, b } = c;
  if (!a.isStatic) {
    a.vx -= lambda * nx * a.invMass;
    a.vy -= lambda * ny * a.invMass;
    a.av -= a.invI * cross(c.raX, c.raY, lambda * nx, lambda * ny);
  }
  if (!b.isStatic) {
    b.vx += lambda * nx * b.invMass;
    b.vy += lambda * ny * b.invMass;
    b.av += b.invI * cross(c.rbX, c.rbY, lambda * nx, lambda * ny);
  }
  if ((!a.isStatic && a.sleeping) || (!b.isStatic && b.sleeping)) {
    // A resting body hit hard wakes up.
    if (!a.isStatic && Math.abs(lambda) > 2) a.sleeping = false;
    if (!b.isStatic && Math.abs(lambda) > 2) b.sleeping = false;
  }
}
