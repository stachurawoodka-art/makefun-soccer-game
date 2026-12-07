// Canvas rendering: the stadium stands and crowd, the marked pitch, the goals
// with nets, the players in their club kits, the ball with its shadow and trail,
// and goal confetti. All art is drawn in code — no image files.

import {
  BALL_R, CANVAS_H, CANVAS_W, GOAL_DEPTH, GOAL_MOUTH, PITCH, PLAYER_R,
  goalMouthBottom, goalMouthTop, pitchCenterX, pitchCenterY,
} from './config.js';
import { RNG, clamp } from './rng.js';

// Seeded crowd dots, generated once per page load from a fixed seed so the
// stands look identical in every screenshot.
let crowdDots = null;
function getCrowdDots() {
  if (crowdDots) return crowdDots;
  const rng = new RNG(424242);
  const dots = [];
  const palette = ['#e5e7eb', '#fca5a5', '#93c5fd', '#fde68a', '#86efac', '#f0abfc', '#fda4af', '#a5b4fc'];
  for (let i = 0; i < 2600; i++) {
    // Ring around the pitch, denser on the long sides.
    const side = Math.floor(rng.next() * 4);
    let x, y;
    if (side === 0) { x = rng.range(0, CANVAS_W); y = rng.range(0, PITCH.y - 8); }
    else if (side === 1) { x = rng.range(0, CANVAS_W); y = rng.range(PITCH.y + PITCH.h + 8, CANVAS_H - 64); }
    else if (side === 2) { x = rng.range(0, PITCH.x - 6); y = rng.range(PITCH.y, PITCH.y + PITCH.h); }
    else { x = rng.range(PITCH.x + PITCH.w + 6, 1004); y = rng.range(PITCH.y, PITCH.y + PITCH.h); }
    dots.push({ x, y, c: rng.pick(palette), r: rng.range(1.6, 3.4), phase: rng.range(0, Math.PI * 2) });
  }
  crowdDots = dots;
  return dots;
}

export function drawStands(ctx, time, excite) {
  // Dark stadium bowl.
  const g = ctx.createLinearGradient(0, 0, 0, CANVAS_H);
  g.addColorStop(0, '#0b1026');
  g.addColorStop(0.5, '#131a3a');
  g.addColorStop(1, '#0b1026');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  // Floodlight glow in the corners.
  for (const [x, y] of [[60, 30], [1220, 30], [60, 770], [1220, 770]]) {
    const rg = ctx.createRadialGradient(x, y, 4, x, y, 260);
    rg.addColorStop(0, 'rgba(255,244,200,0.20)');
    rg.addColorStop(1, 'rgba(255,244,200,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x - 260, y - 260, 520, 520);
  }
  // The crowd: thousands of dots, waving when a goal goes in.
  const dots = getCrowdDots();
  for (const d of dots) {
    let dy = 0;
    if (excite > 0.05) dy = -Math.abs(Math.sin(time * 9 + d.x * 0.02 + d.phase)) * 7 * excite;
    ctx.fillStyle = d.c;
    ctx.globalAlpha = 0.55 + 0.45 * Math.sin(d.phase);
    ctx.fillRect(d.x, d.y + dy, d.r, d.r);
  }
  ctx.globalAlpha = 1;
}

export function drawPitch(ctx) {
  const { x, y, w, h } = PITCH;
  // Apron shadow, then the grass with mowing stripes.
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(x - 6, y - 6, w + 12, h + 12);
  const stripeW = w / 12;
  for (let i = 0; i < 12; i++) {
    ctx.fillStyle = i % 2 === 0 ? '#2f9e44' : '#2a8f3c';
    ctx.fillRect(x + i * stripeW, y, stripeW + 1, h);
  }
  // Subtle grass noise (seeded, same every frame).
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  const rng = new RNG(777);
  for (let i = 0; i < 300; i++) {
    ctx.fillRect(x + rng.range(0, w), y + rng.range(0, h), 3, 2);
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineWidth = 2.5;
  // Boundary.
  ctx.strokeRect(x, y, w, h);
  // Halfway line and centre circle + spot.
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y);
  ctx.lineTo(x + w / 2, y + h);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(x + w / 2, y + h / 2, 4, 0, Math.PI * 2);
  ctx.fill();
  // Penalty boxes, six-yard boxes, penalty spots and arcs, both ends.
  for (const left of [true, false]) {
    const gx = left ? x : x + w;
    const dir = left ? 1 : -1;
    ctx.strokeRect(left ? x : x + w - 132, y + h / 2 - 158, 132, 316);
    ctx.strokeRect(left ? x : x + w - 58, y + h / 2 - 96, 58, 192);
    ctx.beginPath();
    ctx.arc(gx + dir * 96, y + h / 2, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(gx + dir * 96, y + h / 2, 62, left ? -0.93 : Math.PI - 0.93, left ? 0.93 : Math.PI + 0.93);
    ctx.stroke();
  }
  // Corner arcs.
  for (const [cx, cy, a0, a1] of [
    [x, y, 0, Math.PI / 2], [x + w, y, Math.PI / 2, Math.PI],
    [x + w, y + h, Math.PI, Math.PI * 1.5], [x, y + h, Math.PI * 1.5, Math.PI * 2],
  ]) {
    ctx.beginPath();
    ctx.arc(cx, cy, 14, a0, a1);
    ctx.stroke();
  }
  drawGoals(ctx);
}

function drawGoals(ctx) {
  const { x, y, w, h } = PITCH;
  const cy = y + h / 2;
  for (const left of [true, false]) {
    const gx = left ? x : x + w;
    const outer = left ? gx - GOAL_DEPTH : gx;
    // Net box behind the line.
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.fillRect(outer, cy - GOAL_MOUTH / 2, GOAL_DEPTH, GOAL_MOUTH);
    ctx.strokeStyle = 'rgba(148,163,184,0.9)';
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      const ny = cy - GOAL_MOUTH / 2 + (GOAL_MOUTH / 5) * i;
      ctx.beginPath(); ctx.moveTo(outer, ny); ctx.lineTo(outer + GOAL_DEPTH, ny); ctx.stroke();
    }
    for (let i = 1; i < 3; i++) {
      const nx = outer + (GOAL_DEPTH / 3) * i;
      ctx.beginPath(); ctx.moveTo(nx, cy - GOAL_MOUTH / 2); ctx.lineTo(nx, cy + GOAL_MOUTH / 2); ctx.stroke();
    }
    // Posts and crossbar.
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(gx - 3, cy - GOAL_MOUTH / 2 - 3, 6, 6);
    ctx.fillRect(gx - 3, cy + GOAL_MOUTH / 2 - 3, 6, 6);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(gx - 2, cy - GOAL_MOUTH / 2, 4, GOAL_MOUTH);
  }
}

export function drawBall(ctx, ball, trail) {
  // Trail: fading ghost of where the ball has been (reads at speed).
  for (let i = 0; i < trail.length; i++) {
    const t = trail[i];
    ctx.globalAlpha = (i / trail.length) * 0.35;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(t.x, t.y, BALL_R * (0.5 + 0.5 * (i / trail.length)), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Shadow on the grass (shrinks and fades as the ball rises).
  const shadowScale = clamp(1 - ball.z / 220, 0.35, 1);
  ctx.fillStyle = `rgba(0,0,0,${0.35 * shadowScale})`;
  ctx.beginPath();
  ctx.ellipse(ball.x, ball.y, BALL_R * 1.5 * shadowScale, BALL_R * 0.7 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();
  // The ball itself, lifted by its height above the grass.
  const by = ball.y - ball.z;
  const r = BALL_R * (1 + ball.z / 500);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ball.x, by, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 1.4;
  ctx.stroke();
  // Pentagon patches so the spin reads.
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(ball.x, by, r * 0.38, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    const a = ball.spin + (i * Math.PI * 2) / 3;
    ctx.beginPath();
    ctx.arc(ball.x + Math.cos(a) * r * 0.72, by + Math.sin(a) * r * 0.72, r * 0.16, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawPlayer(ctx, p, club, isControlled, isBallOwner) {
  const x = p.x;
  const y = p.y;
  // Ground shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.3)';
  ctx.beginPath();
  ctx.ellipse(x, y + PLAYER_R * 0.75, PLAYER_R, PLAYER_R * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();
  // Kit circle: primary shirt, secondary ring, number.
  ctx.fillStyle = club.primary;
  ctx.beginPath();
  ctx.arc(x, y, PLAYER_R, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = club.secondary;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Facing tick.
  ctx.strokeStyle = club.secondary;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x + Math.cos(p.facing) * (PLAYER_R + 5), y + Math.sin(p.facing) * (PLAYER_R + 5));
  ctx.stroke();
  // Number.
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 11px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(p.number), x, y + 0.5);
  // Role tag above the head for the keeper and the captain.
  if (p.role === 'GK') {
    ctx.fillStyle = '#fde047';
    ctx.font = 'bold 9px system-ui, sans-serif';
    ctx.fillText('GK', x, y - PLAYER_R - 8);
  }
  // Controlled-player ring + name + stamina bar.
  if (isControlled) {
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(x, y, PLAYER_R + 5, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 11px system-ui, sans-serif';
    const label = `${p.name}  #${p.number}`;
    const w = ctx.measureText(label).width + 12;
    ctx.fillStyle = 'rgba(253,224,71,0.95)';
    ctx.beginPath();
    ctx.roundRect(x - w / 2, y - PLAYER_R - 30, w, 16, 8);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.fillText(label, x, y - PLAYER_R - 22);
    // Stamina bar under the player.
    ctx.fillStyle = 'rgba(15,23,42,0.7)';
    ctx.fillRect(x - 18, y + PLAYER_R + 6, 36, 5);
    ctx.fillStyle = p.stamina > 35 ? '#4ade80' : '#f87171';
    ctx.fillRect(x - 18, y + PLAYER_R + 6, 36 * (p.stamina / 100), 5);
  }
  if (isBallOwner && !isControlled) {
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, PLAYER_R + 4, 0, Math.PI * 2);
    ctx.stroke();
  }
}

export function drawConfetti(ctx, confetti) {
  for (const c of confetti) {
    ctx.globalAlpha = clamp(c.life, 0, 1);
    ctx.fillStyle = c.color;
    ctx.fillRect(c.x - c.size / 2, c.y - c.size / 2, c.size, c.size * 0.6);
  }
  ctx.globalAlpha = 1;
}
