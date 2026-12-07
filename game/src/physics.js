// Ball physics and on-ball actions: dribbling, passing, shooting, tackling, saves,
// throw-ins, corners and goal kicks. Pure simulation — no canvas, no DOM — so the
// Node self-test can run whole matches through it.

import {
  BALL_R, CROSSBAR_Z, GOAL_DEPTH, GOAL_MOUTH, PITCH, PLAYER_R,
  goalMouthBottom, goalMouthTop, pitchCenterX, pitchCenterY,
} from './config.js';
import { clamp, dist } from './rng.js';

export function makeBall() {
  return {
    x: pitchCenterX(), y: pitchCenterY(), z: 0,
    vx: 0, vy: 0, vz: 0,
    owner: null, // player object currently dribbling it, or null when loose
    lastTouch: null, // team index (0 home, 1 away) that last touched it
    spin: 0,
  };
}

// Speed a player runs at, from pace and stamina (sprinting costs stamina).
export function playerSpeed(p, sprinting) {
  const pace = p.skills.PAC / 100;
  const staminaFactor = 0.72 + 0.28 * (p.stamina / 100);
  const base = 132 + pace * 62;
  return base * staminaFactor * (sprinting ? 1.32 : 1);
}

function ballFriction(dt) { return Math.exp(-0.8 * dt); }

// One physics tick for a loose ball: roll, bounce off the crossbar height, posts.
export function stepLooseBall(ball, dt) {
  ball.prevX = ball.x;
  if (ball.coolTicks > 0) {
    ball.coolTicks--;
    if (ball.coolTicks === 0) ball.coolOwner = null;
  }
  ball.vx *= ballFriction(dt);
  ball.vy *= ballFriction(dt);
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= 920 * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (ball.vz < -60) ball.vz = -ball.vz * 0.42;
      else ball.vz = 0;
    }
  }
  if (Math.abs(ball.vx) < 2) ball.vx = 0;
  if (Math.abs(ball.vy) < 2) ball.vy = 0;
}

// Keep a dribbled ball glued just ahead of its owner.
export function dribbleBall(ball, owner) {
  ball.prevX = ball.x;
  const ahead = 15;
  ball.x = owner.x + Math.cos(owner.facing) * ahead;
  ball.y = owner.y + Math.sin(owner.facing) * ahead;
  ball.z = 0;
  ball.vx = owner.vx;
  ball.vy = owner.vy;
  ball.vz = 0;
}

export function givePossession(ball, player) {
  ball.owner = player;
  player.hasBall = true;
  ball.lastTouch = player.team;
  ball.prevX = ball.x;
  ball.vx = 0; ball.vy = 0; ball.vz = 0;
}

export function looseBall(ball, vx, vy, vz, team) {
  if (ball.owner) ball.owner.hasBall = false;
  ball.owner = null;
  ball.prevX = ball.x;
  ball.vx = vx; ball.vy = vy; ball.vz = vz || 0;
  if (team !== undefined && team !== null) ball.lastTouch = team;
}

// Pass to a teammate: the ball travels to where they will be, with a lead.
export function doPass(ball, passer, target, rng) {
  const lead = 0.35;
  const tx = target.x + target.vx * lead;
  const ty = target.y + target.vy * lead;
  const d = dist(ball.x, ball.y, tx, ty);
  const speed = clamp(300 + d * 1.15, 320, 640);
  const a = Math.atan2(ty - ball.y, tx - ball.x);
  const wobble = rng.spread() * 0.03 * (100 - passer.skills.PAS) / 40;
  looseBall(ball, Math.cos(a + wobble) * speed, Math.sin(a + wobble) * speed, 0, passer.team);
  // The passer cannot instantly re-catch their own pass.
  ball.coolOwner = passer;
  ball.coolTicks = 10;
  passer.passes += 1;
  passer.facing = a;
  return { target, speed };
}

// Shoot at the opposing goal: aim near a post, ball rises off the boot.
export function doShoot(ball, shooter, rng) {
  const attackRight = shooter.team === 0;
  const goalX = attackRight ? PITCH.x + PITCH.w : PITCH.x;
  const aimY = pitchCenterY() + rng.spread() * (GOAL_MOUTH / 2 - 14) * (shooter.skills.SHO > 82 ? 1.15 : 1.35);
  const a = Math.atan2(aimY - ball.y, goalX - ball.x);
  const power = 470 + shooter.skills.SHO * 1.9 + rng.range(0, 40);
  const rise = 150 + rng.range(0, 130) + shooter.skills.SHO * 0.6;
  looseBall(ball, Math.cos(a) * power, Math.sin(a) * power, rise, shooter.team);
  // The shooter cannot instantly re-catch their own shot.
  ball.coolOwner = shooter;
  ball.coolTicks = 10;
  shooter.shots += 1;
  shooter.facing = a;
  return { aimY, power };
}

// Can this player reach the ball right now (low ball, close enough)?
export function canReachBall(p, ball) {
  return ball.z < 26 && dist(p.x, p.y, ball.x, ball.y) < PLAYER_R + BALL_R + 9;
}

// A defender's tackle attempt on the carrier. Returns 'steal' | 'foul' | 'miss'.
export function attemptTackle(rng, defender, carrier) {
  const skillGap = (defender.skills.TAC - carrier.skills.PAS) / 100;
  const stealChance = 0.16 + skillGap * 0.9;
  if (rng.chance(Math.max(0.05, stealChance))) return 'steal';
  // A mistimed lunge from behind can be a foul.
  const behind = Math.cos(defender.facing - carrier.facing) < -0.2;
  if (behind && defender.sprinting && rng.chance(0.05)) return 'foul';
  return 'miss';
}

// Goalkeeper save: ball heading for the goal and close enough to dive at.
export function gkCanSave(gk, ball) {
  if (ball.owner) return false;
  const goalX = gk.team === 0 ? PITCH.x : PITCH.x + PITCH.w;
  const headingIn = gk.team === 0 ? ball.vx < -60 : ball.vx > 60;
  if (!headingIn) return false;
  const d = dist(gk.x, gk.y, ball.x, ball.y);
  return d < 300 && ball.z < 90;
}

// Where the ball left the pitch, for restarts. Returns null while in play.
export function outOfBounds(ball) {
  if (ball.x < PITCH.x - GOAL_DEPTH - 2 || ball.x > PITCH.x + PITCH.w + GOAL_DEPTH + 2) {
    // Past a goal line: inside the mouth and under the bar is a goal (checked first
    // by the match), otherwise a goal kick or a corner.
    return 'goal-line';
  }
  if (ball.y < PITCH.y - 2) return 'touch-top';
  if (ball.y > PITCH.y + PITCH.h + 2) return 'touch-bottom';
  return null;
}

// True when the ball crossed a goal line inside the mouth, under the bar, on
// this very tick (prevX still goal-side). A shot over the bar that lands behind
// the line therefore never counts: its crossing tick was above the bar.
// Returns 1 when the AWAY team scores (ball crossed the left line, home's goal),
// 2 when the HOME team scores (ball crossed the right line), 0 otherwise.
export function crossedGoalLine(ball) {
  const inMouth = ball.y > goalMouthTop() + 4 && ball.y < goalMouthBottom() - 4;
  if (!inMouth || ball.z >= CROSSBAR_Z) return 0;
  const prevX = ball.prevX === undefined ? ball.x + 1 : ball.prevX;
  if (ball.x <= PITCH.x - 2 && prevX > PITCH.x - 2) return 1;
  if (ball.x >= PITCH.x + PITCH.w + 2 && prevX < PITCH.x + PITCH.w + 2) return 2;
  return 0;
}

// Keep players inside the pitch (goalkeepers may step into their goal mouth).
export function clampPlayerToPitch(p) {
  p.x = clamp(p.x, PITCH.x - GOAL_DEPTH, PITCH.x + PITCH.w + GOAL_DEPTH);
  p.y = clamp(p.y, PITCH.y - 6, PITCH.y + PITCH.h + 6);
}

// Simple circle separation so players never stack on one spot.
export function separatePlayers(all) {
  for (let i = 0; i < all.length; i++) {
    for (let j = i + 1; j < all.length; j++) {
      const a = all[i];
      const b = all[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      const min = PLAYER_R * 2 - 2;
      if (d > 0.01 && d < min) {
        const push = (min - d) / 2;
        const nx = dx / d;
        const ny = dy / d;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }
}
