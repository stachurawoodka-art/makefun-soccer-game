// DERBY DAWN — bootstrap and game loop. Fixed 60 Hz simulation, canvas render,
// menu mouse/keyboard handling, pause and restart, and the deterministic
// ?shot= screenshot scenes (which render one frozen frame and stop).

import { CANVAS_H, CANVAS_W, CLUBS, DT, FORMATIONS } from './config.js';
import { Match } from './match.js';
import { SoundEngine } from './audio.js';
import { Input } from './input.js';
import { drawBall, drawConfetti, drawPitch, drawPlayer, drawStands } from './render.js';
import {
  drawCountdownBanner, drawFooter, drawFreezeBanner, drawFullTime, drawGoalBanner,
  drawHalftimeBanner, drawMenu, drawPausedBanner, drawScoreboard, drawSidePanel,
} from './hud.js';
import { setupShotScene } from './shots.js';

window.__errors = [];
window.addEventListener('error', (e) => {
  window.__errors.push(String(e.message || e.error || 'error'));
});

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const sound = new SoundEngine();
const input = new Input();
input.attach(canvas);

let match = new Match({ homeClub: 0, awayClub: 1, formation: 0 });
let paused = false;
let time = 0;
let ballTrail = [];
let shotMode = false;
// Debug/testing handle: lets a play-test read the match state (state, clock,
// score, ball) without touching the game's own code paths.
window.__match = match;

if (shotName) {
  shotMode = true;
  match = setupShotScene(shotName);
  window.__match = match;
  document.title = `DERBY DAWN — shot ${shotName}`;
}

function render() {
  // Stands and crowd (the crowd waves on match.crowdExcite).
  drawStands(ctx, time, match.crowdExcite);
  drawPitch(ctx);
  // Ball trail, then players, then the ball.
  const ball = match.ball;
  ballTrail.push({ x: ball.x, y: ball.y - ball.z });
  if (ballTrail.length > 14) ballTrail.shift();
  ball.spin = (ball.spin || 0) + (Math.abs(ball.vx) + Math.abs(ball.vy)) * 0.0004;
  for (const team of match.teams) {
    for (const p of team.players) {
      drawPlayer(ctx, p, team.club, match.controlled === p, ball.owner === p);
    }
  }
  drawBall(ctx, ball, ballTrail);
  drawConfetti(ctx, match.confetti);
  // HUD: scoreboard, side panel, footer, then state banners.
  drawScoreboard(ctx, match);
  drawSidePanel(ctx, match);
  drawFooter(ctx, match);
  if (match.state === 'menu') drawMenu(ctx, match);
  else if (match.state === 'countdown') drawCountdownBanner(ctx, match);
  else if (match.state === 'goal') drawGoalBanner(ctx, match);
  else if (match.state === 'halftime') drawHalftimeBanner(ctx, match);
  else if (match.state === 'fulltime') drawFullTime(ctx, match);
  else if (match.state === 'play' && match.freeze > 0) drawFreezeBanner(ctx, match);
  if (paused && match.state !== 'menu') drawPausedBanner(ctx);
  window.__shotReady = true;
}

// ---- menu interaction -------------------------------------------------------
function menuClick(x, y) {
  if (match.state !== 'menu') return;
  const cx = (CANVAS_W - 248) / 2;
  // Club cards.
  for (const side of [0, 1]) {
    const cardX = side === 0 ? cx - 470 - 12 : cx + 12;
    const cardY = 250;
    if (x >= cardX && x <= cardX + 470 && y >= cardY && y <= cardY + 250) {
      const i = Math.floor((y - cardY - 44) / 24);
      if (i >= 0 && i < CLUBS.length) {
        if (side === 0) match.selectHome(i);
        else match.selectAway(i);
        return;
      }
    }
  }
  // Formation chips.
  const fy = 250 + 250 + 22 + 12;
  let fx = cx - (FORMATIONS.length * 132) / 2;
  for (let i = 0; i < FORMATIONS.length; i++) {
    if (x >= fx && x <= fx + 124 && y >= fy && y <= fy + 26) {
      match.formationIndex = i;
      match.teams.forEach((t) => { t.formationIndex = i; });
      sound.play('click');
      return;
    }
    fx += 132;
  }
  // Kick-off button.
  const by = 250 + 250 + 22 + 58;
  if (x >= cx - 170 && x <= cx + 170 && y >= by && y <= by + 46) {
    match.startMatch();
  }
}

input.onClick = (x, y) => {
  sound.resume();
  menuClick(x, y);
};

input.onKeyDown = (code) => {
  sound.resume();
  if (shotMode) return;
  if (code === 'Space') {
    if (match.state === 'play' || paused) {
      paused = !paused;
      sound.play('click');
    }
    return;
  }
  if (code === 'KeyM') {
    sound.setMuted(!sound.muted);
    return;
  }
  if (code === 'KeyR') {
    if (match.state === 'fulltime') {
      match = new Match({ homeClub: match.homeClubIndex, awayClub: match.awayClubIndex, formation: match.formationIndex });
      window.__match = match;
      match.startMatch();
    } else if (match.state !== 'menu') {
      match.startMatch();
    }
    paused = false;
    return;
  }
  if (match.state === 'menu') {
    if (code === 'Enter') { match.startMatch(); return; }
    if (code.startsWith('Digit')) {
      const n = Number(code.slice(5)) - 1;
      if (n >= 0 && n < CLUBS.length) match.selectHome(n);
      return;
    }
    if (code === 'ArrowLeft' || code === 'ArrowRight') {
      match.cycleFormation(code === 'ArrowRight' ? 1 : -1);
      return;
    }
  }
  if (match.state === 'fulltime' && code === 'KeyM') return;
};

// ---- main loop --------------------------------------------------------------
let last = 0;
let accumulator = 0;

function frame(now) {
  requestAnimationFrame(frame);
  if (last === 0) last = now;
  let elapsed = (now - last) / 1000;
  last = now;
  if (elapsed > 0.25) elapsed = 0.25;
  time += elapsed;
  if (!paused) {
    accumulator += elapsed;
    let steps = 0;
    while (accumulator >= DT && steps < 5) {
      // Drain sound events once per tick batch.
      match.tick(DT, input);
      accumulator -= DT;
      steps++;
    }
    if (steps === 5) accumulator = 0;
    for (const sfx of match.sfx.splice(0)) sound.play(sfx);
  }
  render();
}

if (shotMode) {
  // One frozen frame: the scene is already built, no simulation, no loop.
  render();
} else {
  requestAnimationFrame(frame);
}
