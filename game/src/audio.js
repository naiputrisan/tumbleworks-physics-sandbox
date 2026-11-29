// TUMBLEWORKS sound — tiny WebAudio synth, no audio files. Everything is an
// oscillator or filtered noise burst, created lazily on the first user gesture
// (browsers block audio before that) and guarded so a missing AudioContext
// never throws.
let ctx = null;
let muted = false;

function ac() {
  if (muted) return null;
  try {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

export function unlockAudio() { ac(); }

function blip(freq, dur, type, gain, slideTo) {
  const c = ac();
  if (!c) return;
  try {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, c.currentTime);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, c.currentTime + dur);
    g.gain.setValueAtTime(gain, c.currentTime);
    g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    o.connect(g).connect(c.destination);
    o.start();
    o.stop(c.currentTime + dur + 0.02);
  } catch { /* audio is decoration, never fatal */ }
}

function noiseBurst(dur, gain, lowpass) {
  const c = ac();
  if (!c) return;
  try {
    const len = Math.floor(c.sampleRate * dur);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const f = c.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = lowpass;
    const g = c.createGain();
    g.gain.value = gain;
    src.connect(f).connect(g).connect(c.destination);
    src.start();
  } catch { /* ignore */ }
}

export const sfx = {
  spawn() { blip(520, 0.09, 'sine', 0.12, 760); },
  pour() { blip(900 + Math.random() * 300, 0.03, 'sine', 0.03); },
  bomb() { noiseBurst(0.5, 0.5, 900); blip(90, 0.4, 'sine', 0.4, 38); },
  flip() { blip(300, 0.16, 'triangle', 0.14, 620); },
  wind() { noiseBurst(0.3, 0.12, 1400); },
  spring() { blip(660, 0.08, 'square', 0.06, 880); },
  erase() { blip(220, 0.08, 'sawtooth', 0.06, 110); },
  thud(strength) {
    if (strength < 0.25) return;
    noiseBurst(0.08, 0.1 * strength, 500);
  },
  win() {
    const notes = [523, 659, 784, 1047];
    notes.forEach((n, i) => setTimeout(() => blip(n, 0.22, 'triangle', 0.16), i * 110));
  },
};

export function setMuted(m) { muted = m; }
