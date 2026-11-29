// TUMBLEWORKS — tuning numbers and colours in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720, groundY: 664 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** Gravity, px/s^2. Flips sign with the G key. */
export const GRAVITY = 980;

/** Settled solver numbers (verified stable in playtesting). */
export const SOLVER = {
  iterations: 12,
  warmStarting: true,
  /** Friction impulse is applied on iteration 0 only. */
  frictionIteration: 0,
  /** Relative normal speed below this is snapped to rest (no jitter, no bounce). */
  normalSnap: 0.3,
  /** Baumgarte positional-correction factor and allowed penetration slop (px). */
  baumgarte: 0.2,
  slop: 0.5,
  /** A body slower than this (px/s) for this many frames falls asleep. */
  sleepSpeed: 9,
  sleepFrames: 45,
};

export const BOMB = { radius: 230, impulse: 950 };

export const SAND = { radius: 3.5, maxGrains: 520, perFrame: 7 };

export const PALETTE = {
  backdrop: '#141821',
  skyTop: '#1d2436',
  skyBottom: '#12151d',
  ground: '#2b3242',
  groundTop: '#3a4358',
  platform: '#3d4b63',
  ball: '#e5534b',
  crate: '#e8a33d',
  plank: '#c98f4e',
  wheel: '#4fc3f7',
  spring: '#9be15d',
  sand: '#f2d38a',
  bomb: '#2a2f3a',
  text: '#eef1f5',
  muted: '#9aa3b5',
  accent: '#ffd166',
  panel: 'rgba(20, 24, 33, 0.88)',
  panelBorder: '#39415a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'tumbleworks.best';
