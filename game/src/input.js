// TUMBLEWORKS input — mouse and keyboard, wired to the world. Pointer
// coordinates are converted from client space to the 1280x720 playfield.
import { FIELD } from './config.js';
import { unlockAudio } from './audio.js';

export function attachInput(canvas, world, ui) {
  const toField = (e) => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * FIELD.width,
      y: ((e.clientY - rect.top) / rect.height) * FIELD.height,
    };
  };

  let mouseDown = false;
  let pouring = false;

  canvas.addEventListener('pointerdown', (e) => {
    unlockAudio();
    mouseDown = true;
    const p = toField(e);
    canvas.setPointerCapture(e.pointerId);
    if (world.tool === 'grab') {
      world.grabStart(p.x, p.y);
    } else if (world.tool === 'sand') {
      pouring = true;
      pourAt(p);
    } else if (world.tool === 'bomb') {
      world.explode(p.x, p.y);
    } else if (world.tool === 'spring') {
      world.springClick(p.x, p.y);
    } else if (world.tool === 'erase') {
      world.eraseAt(p.x, p.y);
    } else {
      world.spawn(world.tool, p.x, p.y);
    }
  });

  canvas.addEventListener('pointermove', (e) => {
    const p = toField(e);
    if (world.tool === 'grab' && mouseDown) world.grabMove(p.x, p.y);
    if (pouring) pourAt(p);
  });

  const endPointer = () => {
    mouseDown = false;
    pouring = false;
    world.grabEnd();
  };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);

  function pourAt(p) {
    for (let i = 0; i < 5; i++) world.pourGrain(p.x, p.y);
  }

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
    const k = e.key.toLowerCase();
    if (k === ' ') { e.preventDefault(); world.togglePause(); ui.sync(); return; }
    if (k === 'g') { world.toggleGravity(); ui.sync(); return; }
    if (k === 'w') { world.toggleWind(); ui.sync(); return; }
    if (k === 's') { world.toggleSlowMo(); ui.sync(); return; }
    if (k === 'r') { world.reset(); ui.sync(); return; }
    if (k === 'c') { world.buildChallenge(world.challenge); ui.sync(); return; }
    const tool = ['grab', 'ball', 'crate', 'plank', 'wheel', 'spring', 'bomb', 'sand', 'erase']
      .find((t, i) => String(i + 1) === k);
    if (tool) { world.tool = tool; ui.sync(); }
  });
}
