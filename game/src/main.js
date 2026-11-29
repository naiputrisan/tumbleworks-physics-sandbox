// TUMBLEWORKS bootstrap — canvas loop, DOM toolbar/tabs/HUD, overlays, and
// the debug handle the verifier reads (window.__tumbleDebug).
import { FIELD, STEP, BEST_KEY } from './config.js';
import { World, CHALLENGES, TOOLS } from './world.js';
import { draw } from './render.js';
import { attachInput } from './input.js';
import { sfx, unlockAudio, setMuted } from './audio.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const overlay = document.getElementById('overlay');
const titleCard = document.getElementById('titleCard');
const winCard = document.getElementById('winCard');
const wreckFill = document.getElementById('wreckFill');
const wreckPct = document.getElementById('wreckPct');
const scoreVal = document.getElementById('scoreVal');
const bestVal = document.getElementById('bestVal');
const challengeName = document.getElementById('challengeName');
const challengeGoal = document.getElementById('challengeGoal');
const toolHint = document.getElementById('toolHint');

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const seed = Number(params.get('seed') || '1') || 1;

const world = new World();
try { world.best = Number(localStorage.getItem(BEST_KEY) || '0') || 0; } catch { world.best = 0; }

if (shotName) {
  stageShot(shotName, world, seed);
} else {
  overlay.classList.add('show');
  titleCard.hidden = false;
  winCard.hidden = true;
}

// ---- toolbar ----
const toolbar = document.getElementById('toolbar');
for (const t of TOOLS) {
  const b = document.createElement('button');
  b.className = 'tool';
  b.dataset.tool = t.id;
  b.title = `${t.name} (${t.key}) — ${t.hint}`;
  b.innerHTML = `<span class="k">${t.key}</span> ${t.name}`;
  b.addEventListener('click', () => { unlockAudio(); world.tool = t.id; sync(); });
  toolbar.appendChild(b);
}

// ---- challenge tabs ----
const tabs = document.getElementById('challengeTabs');
for (const [id, c] of Object.entries(CHALLENGES)) {
  const b = document.createElement('button');
  b.className = 'tab';
  b.dataset.id = id;
  b.textContent = c.name;
  b.addEventListener('click', () => {
    unlockAudio();
    world.buildChallenge(id);
    overlay.classList.remove('show');
    sync();
  });
  tabs.appendChild(b);
}

// ---- toggle buttons ----
function bindToggle(id, fn) {
  const el = document.getElementById(id);
  if (!el) return;
  el.addEventListener('click', () => { unlockAudio(); fn(); sync(); });
}
bindToggle('gravityBtn', () => world.toggleGravity());
bindToggle('windBtn', () => world.toggleWind());
bindToggle('slowBtn', () => world.toggleSlowMo());
bindToggle('pauseBtn', () => world.togglePause());
bindToggle('resetBtn', () => world.reset());
bindToggle('clearBtn', () => world.buildChallenge(world.challenge));
bindToggle('muteBtn', () => { muted = !muted; setMuted(muted); document.getElementById('muteBtn').textContent = muted ? '🔇 Sound' : '🔊 Sound'; });

let muted = false;
document.getElementById('playBtn').addEventListener('click', () => {
  unlockAudio();
  overlay.classList.remove('show');
});
document.getElementById('againBtn').addEventListener('click', () => {
  unlockAudio();
  world.reset();
  overlay.classList.remove('show');
  sync();
});

function sync() {
  for (const b of toolbar.querySelectorAll('.tool')) {
    b.classList.toggle('active', b.dataset.tool === world.tool);
  }
  for (const b of tabs.querySelectorAll('.tab')) {
    b.classList.toggle('active', b.dataset.id === world.challenge);
  }
  const c = CHALLENGES[world.challenge];
  challengeName.textContent = c.name;
  challengeGoal.textContent = c.goal;
  const tool = TOOLS.find((t) => t.id === world.tool);
  toolHint.textContent = tool ? `${tool.name} — ${tool.hint}` : '';
  const set = (id, on, label) => {
    const el = document.getElementById(id);
    if (el) { el.classList.toggle('on', on); if (label) el.textContent = label; }
  };
  set('gravityBtn', world.gravityDir < 0, world.gravityDir < 0 ? '⬆ Gravity' : '⬇ Gravity');
  set('windBtn', world.wind !== 0, '🌬 Wind');
  set('slowBtn', world.slowMo, '🐢 Slow-mo');
  set('pauseBtn', world.paused, world.paused ? '▶ Resume' : '⏸ Pause');
}

attachInput(canvas, world, { sync });

// ---- sound hooks: drain world.events each frame ----
function drainEvents() {
  for (const e of world.events) {
    if (e.type === 'spawn') sfx.spawn();
    else if (e.type === 'pour') sfx.pour();
    else if (e.type === 'bomb') sfx.bomb();
    else if (e.type === 'flip') sfx.flip();
    else if (e.type === 'wind') sfx.wind();
    else if (e.type === 'spring') sfx.spring();
    else if (e.type === 'erase') sfx.erase();
    else if (e.type === 'win') sfx.win();
  }
  world.events.length = 0;
}

// ---- main loop: fixed-step accumulator ----
let last = performance.now();
let acc = 0;
let frames = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  let n = 0;
  while (acc >= STEP && n < 5) {
    world.step(STEP);
    acc -= STEP;
    n++;
  }
  if (n === 5) acc = 0;
  drainEvents();
  // Win card.
  if (world.winShown && winCard.hidden) {
    winCard.hidden = false;
    titleCard.hidden = true;
    document.getElementById('winScore').textContent = String(world.score);
    document.getElementById('winChallenge').textContent = CHALLENGES[world.challenge].name;
    overlay.classList.add('show');
    world.winShown = false;
    try { localStorage.setItem(BEST_KEY, String(world.best)); } catch { /* ignore */ }
  }
  // HUD.
  const w = world.wreckFraction();
  wreckFill.style.width = `${Math.round(w * 100)}%`;
  wreckPct.textContent = `${Math.round(w * 100)}%`;
  scoreVal.textContent = String(world.score);
  bestVal.textContent = String(Math.max(world.best, world.score));
  draw(ctx, world, { time: now / 1000 });
  frames++;
  if (frames === 3) window.__tumbleReady = true;
  requestAnimationFrame(frame);
}
sync();
requestAnimationFrame(frame);

// ---- debug handle for automated verification ----
window.__tumbleDebug = {
  bodyCount: () => world.bodyCount(),
  firstBallPos: () => {
    const b = world.firstBall();
    if (!b) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + (b.x / FIELD.width) * rect.width,
      y: rect.top + (b.y / FIELD.height) * rect.height,
    };
  },
  maxSpeed: () => world.maxSpeed(),
  gravityY: () => 980 * world.gravityDir,
  sandCount: () => world.sandGrains,
  challenge: () => world.challenge,
  paused: () => world.paused,
  wreck: () => world.wreckFraction(),
  score: () => world.score,
  tool: () => world.tool,
  won: () => world.won,
  bodies: () => world.physics.bodies.filter((b) => !b.removed && !b.isStatic).map((b) => ({
    kind: b.kind, x: Math.round(b.x), y: Math.round(b.y),
    angle: +b.angle.toFixed(2), vx: Math.round(b.vx), vy: Math.round(b.vy),
  })),
};
