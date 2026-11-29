// TUMBLEWORKS renderer — Canvas 2D. Draws the sky, ground, bodies, springs,
// sand, particles, confetti, wind streaks and the grab line. HUD lives in DOM.
import { FIELD, PALETTE } from './config.js';

export function draw(ctx, world, view) {
  const { width, height } = FIELD;
  ctx.save();
  if (world.shake > 0) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  // Sky.
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(1, PALETTE.skyBottom);
  ctx.fillStyle = sky;
  ctx.fillRect(-20, -20, width + 40, height + 40);
  // Faint grid.
  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= width; x += 80) { ctx.moveTo(x, 0); ctx.lineTo(x, height); }
  for (let y = 0; y <= height; y += 80) { ctx.moveTo(0, y); ctx.lineTo(width, y); }
  ctx.stroke();

  // Springs (under bodies).
  ctx.strokeStyle = PALETTE.spring;
  ctx.lineWidth = 3;
  for (const s of world.physics.springs) {
    if (s.removed || s === world.grabSpring) continue;
    const aPt = springAnchor(s.a, s.ax || 0, s.ay || 0, s.px, s.py);
    const bPt = springAnchor(s.b, s.bx || 0, s.by || 0, s.qx, s.qy);
    drawSpringLine(ctx, aPt.x, aPt.y, bPt.x, bPt.y);
  }

  // Bodies.
  for (const b of world.physics.bodies) {
    if (b.removed) continue;
    if (b.isStatic) { drawStatic(ctx, b); continue; }
    if (b.sand) {
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      continue;
    }
    ctx.save();
    ctx.translate(b.x, b.y);
    ctx.rotate(b.angle);
    if (b.shape === 'circle') {
      ctx.fillStyle = b.color;
      ctx.beginPath();
      ctx.arc(0, 0, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.stroke();
      // Spoke so rotation reads.
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(b.r * 0.85, 0);
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.stroke();
      if (b.kind === 'boulder') {
        ctx.fillStyle = 'rgba(255,255,255,0.18)';
        ctx.beginPath();
        ctx.arc(-b.r * 0.3, -b.r * 0.3, b.r * 0.3, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.fillStyle = b.color;
      ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)';
      ctx.lineWidth = 2;
      ctx.strokeRect(-b.w / 2, -b.h / 2, b.w, b.h);
      if (b.kind === 'crate') {
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.moveTo(-b.w / 2 + 5, -b.h / 2 + 5);
        ctx.lineTo(b.w / 2 - 5, b.h / 2 - 5);
        ctx.moveTo(b.w / 2 - 5, -b.h / 2 + 5);
        ctx.lineTo(-b.w / 2 + 5, b.h / 2 - 5);
        ctx.stroke();
      } else if (b.kind === 'domino') {
        ctx.fillStyle = 'rgba(255,255,255,0.85)';
        ctx.beginPath();
        ctx.arc(0, -b.h / 4, 3, 0, Math.PI * 2);
        ctx.arc(0, b.h / 4, 3, 0, Math.PI * 2);
        ctx.fill();
      } else if (b.kind === 'plank') {
        ctx.strokeStyle = 'rgba(0,0,0,0.25)';
        ctx.beginPath();
        ctx.moveTo(-b.w / 2 + 4, 0);
        ctx.lineTo(b.w / 2 - 4, 0);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // Grab line.
  if (world.grabSpring && world.grabbed) {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(world.grabbed.x, world.grabbed.y);
    ctx.lineTo(world.grabSpring.mx, world.grabSpring.my);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Spring-tool pending pick marker.
  if (world.springFirst) {
    const p = world.springFirst;
    const x = p.body ? p.body.x : p.x, y = p.body ? p.body.y : p.y;
    ctx.strokeStyle = PALETTE.spring;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, 16, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Particles (bomb sparks).
  for (const pt of world.particles) {
    ctx.globalAlpha = Math.max(0, pt.life * 1.6);
    ctx.fillStyle = pt.color;
    ctx.fillRect(pt.x - pt.size / 2, pt.y - pt.size / 2, pt.size, pt.size);
  }
  ctx.globalAlpha = 1;

  // Confetti.
  for (const c of world.confetti) {
    ctx.save();
    ctx.translate(c.x, c.y);
    ctx.rotate(c.rot);
    ctx.fillStyle = c.color;
    ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
    ctx.restore();
  }

  // Wind streaks.
  if (world.wind !== 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.18)';
    ctx.lineWidth = 2;
    const t = view.time;
    for (let i = 0; i < 14; i++) {
      const y = 40 + ((i * 53 + Math.floor(t * 240)) % 620);
      const x = ((i * 197 + Math.floor(t * 520)) % 1400) - 60;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 42, y);
      ctx.stroke();
    }
  }

  ctx.restore();
}

function springAnchor(body, lx, ly, px, py) {
  if (!body) return { x: px, y: py };
  const c = Math.cos(body.angle), s = Math.sin(body.angle);
  return { x: body.x + lx * c - ly * s, y: body.y + lx * s + ly * c };
}

function drawSpringLine(ctx, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const coils = Math.max(3, Math.floor(len / 16));
  ctx.beginPath();
  ctx.moveTo(ax, ay);
  for (let i = 1; i < coils; i++) {
    const t = i / coils;
    const off = (i % 2 ? 6 : -6);
    ctx.lineTo(ax + dx * t + nx * off, ay + dy * t + ny * off);
  }
  ctx.lineTo(bx, by);
  ctx.stroke();
}

function drawStatic(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y);
  ctx.rotate(b.angle);
  if (b.kind === 'ground' || b.kind === 'ceiling' || b.kind === 'wall') {
    ctx.fillStyle = b.kind === 'ground' ? PALETTE.ground : PALETTE.skyBottom;
    ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
    if (b.kind === 'ground') {
      ctx.fillStyle = PALETTE.groundTop;
      ctx.fillRect(-b.w / 2, -b.h / 2, b.w, 6);
    }
  } else if (b.kind === 'platform') {
    ctx.fillStyle = PALETTE.platform;
    ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.fillRect(-b.w / 2, -b.h / 2, b.w, 5);
  }
  ctx.restore();
}
