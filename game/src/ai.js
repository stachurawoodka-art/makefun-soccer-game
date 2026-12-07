// Match AI: formation holding, pressing, marking, dribbling, passing and shooting
// decisions, goalkeeper positioning and dives, and auto-switching the human's
// controlled player to the outfielder nearest the ball.

import { FORMATIONS, GOAL_MOUTH, PITCH, pitchCenterX, pitchCenterY } from './config.js';
import { angleTo, clamp, dist } from './rng.js';
import { attemptTackle, canReachBall, doPass, doShoot, gkCanSave, playerSpeed } from './physics.js';

// Steer a player toward a point at their current speed.
export function steerPlayer(p, tx, ty, dt, sprinting) {
  const d = dist(p.x, p.y, tx, ty);
  if (d < 4) { p.vx *= 0.8; p.vy *= 0.8; return; }
  const sp = playerSpeed(p, sprinting);
  const a = angleTo(p.x, p.y, tx, ty);
  p.vx = Math.cos(a) * sp;
  p.vy = Math.sin(a) * sp;
  p.facing = a;
  p.sprinting = sprinting;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}

// Formation anchor for an outfield player, shifted toward the ball so the shape
// breathes with play instead of standing on painted spots.
export function anchorFor(p, ball, formationIndex, home) {
  const formation = FORMATIONS[formationIndex];
  const idx = p.formationIndex;
  if (idx === 0) return { x: p.x, y: p.y }; // goalkeeper is handled separately
  const spot = formation.spots[idx - 1];
  // Spots are fractions of a team's own half (0 = own goal line, 1 = halfway);
  // away's half is mirrored around the centre of the pitch.
  const baseX = home
    ? PITCH.x + (PITCH.w / 2) * spot[0]
    : PITCH.x + PITCH.w - (PITCH.w / 2) * spot[0];
  const baseY = PITCH.y + PITCH.h * spot[1];
  const ballPull = 0.34;
  const midX = PITCH.x + PITCH.w / 2;
  const x = baseX + (ball.x - midX) * ballPull * 0.55;
  const y = baseY + (ball.y - (PITCH.y + PITCH.h / 2)) * ballPull * 0.55;
  return {
    x: clamp(x, PITCH.x + 20, PITCH.x + PITCH.w - 20),
    y: clamp(y, PITCH.y + 16, PITCH.y + PITCH.h - 16),
  };
}

// Pick the best pass target: forward progress, openness and the receiver's skill.
export function pickPassTarget(passer, teammates, opponents, ball) {
  let best = null;
  let bestScore = -Infinity;
  const attackDir = passer.team === 0 ? 1 : -1;
  for (const t of teammates) {
    if (t === passer || t.role === 'GK') continue;
    const forward = (t.x - passer.x) * attackDir;
    let openness = 999;
    for (const o of opponents) openness = Math.min(openness, dist(t.x, t.y, o.x, o.y));
    const d = dist(passer.x, passer.y, t.x, t.y);
    const score = forward * 2.2 + Math.min(openness, 220) * 0.9 - d * 0.25 + t.skills.PAS * 0.4;
    if (score > bestScore) { bestScore = score; best = t; }
  }
  return best;
}

// Decide what an AI-controlled ball carrier does: shoot, pass or dribble.
export function carrierDecision(rng, carrier, teammates, opponents, ball, goalX) {
  const goalDist = Math.abs(goalX - ball.x);
  // Angle to the goal centre relative to the direction this team attacks:
  // home attacks right (0 rad), away attacks left (PI rad).
  const attackAngle = carrier.team === 0 ? 0 : Math.PI;
  let rel = angleTo(ball.x, ball.y, goalX, pitchCenterY()) - attackAngle;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  const goalAngle = Math.abs(rel);
  const inRange = goalDist < 280;
  const pressured = opponents.some((o) => dist(o.x, o.y, carrier.x, carrier.y) < 55);
  if (inRange && goalAngle < 0.75 && rng.chance(0.45 + carrier.skills.SHO / 500)) return 'shoot';
  if (pressured && rng.chance(0.85)) return 'pass';
  if (inRange && rng.chance(0.18)) return 'shoot';
  return 'dribble';
}

// One AI tick for a single outfield player (called every tick; decisions throttled
// by the player's aiTimer so the team does not re-decide 60 times a second).
export function aiOutfieldTick(ctx, p, dt) {
  const { ball, rng, match } = ctx;
  const team = match.teams[p.team];
  const foes = match.teams[1 - p.team].players;
  const mates = team.players;
  const goalX = p.team === 0 ? PITCH.x + PITCH.w : PITCH.x;
  const ownGoalX = p.team === 0 ? PITCH.x : PITCH.x + PITCH.w;
  p.aiTimer -= dt;
  const hasBall = ball.owner === p;

  if (hasBall) {
    // Carrier: drive at the goal, shoot or pass when the moment comes.
    if (p.aiTimer <= 0) {
      p.aiTimer = 0.22 + rng.range(0, 0.15);
      const call = carrierDecision(rng, p, mates, foes, ball, goalX);
      if (call === 'shoot') {
        doShoot(ball, p, rng);
        match.onShot(p);
        return;
      }
      if (call === 'pass') {
        const target = pickPassTarget(p, mates, foes, ball);
        if (target) {
          doPass(ball, p, target, rng);
          match.onPass(p, target);
          return;
        }
      }
    }
    const tx = goalX + (p.team === 0 ? -60 : 60);
    const ty = pitchCenterY() + (p.y - pitchCenterY()) * 0.4;
    const nearestFoe = Math.min(...foes.map((o) => dist(o.x, o.y, p.x, p.y)));
    steerPlayer(p, tx, ty, dt, nearestFoe < 70);
    return;
  }

  // Off the ball: the two nearest outfielders press, the rest hold shape.
  const myDist = dist(p.x, p.y, ball.x, ball.y);
  const pressers = mates.filter((m) => m.role !== 'GK')
    .sort((a, b) => dist(a.x, a.y, ball.x, ball.y) - dist(b.x, b.y, ball.x, ball.y));
  const iAmPresser = pressers[0] === p || pressers[1] === p;
  const ourBall = ball.owner && ball.owner.team === p.team;

  if (!ourBall && iAmPresser && ball.owner) {
    // Press the carrier and try a tackle when close.
    steerPlayer(p, ball.x, ball.y, dt, myDist < 130);
    const carrier = ball.owner;
    if (dist(p.x, p.y, carrier.x, carrier.y) < 26 && p.aiTimer <= 0) {
      p.aiTimer = 1.0;
      const result = attemptTackle(rng, p, carrier);
      if (result === 'steal') {
        match.onTackle(p, carrier, 'steal');
      } else if (result === 'foul') {
        match.onTackle(p, carrier, 'foul');
      }
    }
    return;
  }

  if (!ourBall && !ball.owner) {
    // Loose ball: nearest player chases it.
    if (pressers[0] === p) {
      steerPlayer(p, ball.x, ball.y, dt, myDist < 130);
      return;
    }
  }

  if (ourBall) {
    // Support run: push up into space ahead of the carrier.
    const anchor = anchorFor(p, ball, team.formationIndex, p.team === 0);
    const attackDir = p.team === 0 ? 1 : -1;
    steerPlayer(p, anchor.x + attackDir * 70, anchor.y, dt, false);
    return;
  }

  // Hold formation shape, drifting goal-side of the ball.
  const anchor = anchorFor(p, ball, team.formationIndex, p.team === 0);
  const goalSide = p.team === 0 ? -40 : 40;
  steerPlayer(p, anchor.x + goalSide * 0.4, anchor.y, dt, false);
}

// Goalkeeper: track the ball along the line, dive at shots.
export function aiGoalkeeperTick(ctx, gk, dt) {
  const { ball, rng, match } = ctx;
  const goalX = gk.team === 0 ? PITCH.x : PITCH.x + PITCH.w;
  const homeSide = gk.team === 0;
  const lineX = goalX + (homeSide ? 18 : -18);

  if (ball.owner === gk) {
    // Caught it: hold a beat, then clear long upfield to the furthest mate.
    gk.aiTimer -= dt;
    if (gk.aiTimer <= 0) {
      const mates = match.teams[gk.team].players.filter((m) => m.role !== 'GK');
      const attackDir = gk.team === 0 ? 1 : -1;
      let target = mates[0];
      for (const m of mates) {
        if ((m.x - gk.x) * attackDir > (target.x - gk.x) * attackDir) target = m;
      }
      doPass(ball, gk, target, rng);
      match.onPass(gk, target);
    }
    return;
  }

  if (gk.diving > 0) {
    gk.diving -= dt;
    gk.x += gk.diveX * dt;
    gk.y += gk.diveY * dt;
    // Arrived at the intercept point: stop and hold, so the ball comes to him.
    if (gk.diveTargetX !== undefined && dist(gk.x, gk.y, gk.diveTargetX, gk.diveTargetY) < 14) {
      gk.diving = 0;
      gk.diveX = 0;
      gk.diveY = 0;
    }
    return;
  }

  // Track the ball's height on the line, staying goal-side. Tracking is
  // deliberately slower than a shot, so the keeper must commit to a dive.
  const targetY = clamp(ball.y, pitchCenterY() - GOAL_MOUTH / 2 + 12, pitchCenterY() + GOAL_MOUTH / 2 - 12);
  const tx = lineX;
  const ty = targetY;
  const d = dist(gk.x, gk.y, tx, ty);
  if (d > 6) {
    const sp = playerSpeed(gk, false) * 0.7;
    const a = angleTo(gk.x, gk.y, tx, ty);
    gk.x += Math.cos(a) * sp * dt;
    gk.y += Math.sin(a) * sp * dt;
    gk.facing = a;
  }

  // Dive at a shot heading for our goal: one decision per shot, taken the
  // first tick the ball is close and fast enough to be a threat. The dive
  // aims where the ball will cross the goal line, not where it is now.
  if (ball.isShot && gk.shotId !== ball.shotId && gkCanSave(gk, ball)) {
    gk.shotId = ball.shotId;
    if (rng.chance(0.85)) {
      const goalX = gk.team === 0 ? PITCH.x : PITCH.x + PITCH.w;
      const t = ball.vx !== 0 ? (goalX - ball.x) / ball.vx : 0;
      const predictedY = clamp(ball.y + ball.vy * Math.max(0, t), pitchCenterY() - GOAL_MOUTH / 2, pitchCenterY() + GOAL_MOUTH / 2);
      const a = angleTo(gk.x, gk.y, goalX + (gk.team === 0 ? 14 : -14), predictedY);
      const sp = 500 + gk.skills.PAC * 1.5;
      gk.diveX = Math.cos(a) * sp;
      gk.diveY = Math.sin(a) * sp;
      gk.diveTargetX = goalX + (gk.team === 0 ? 14 : -14);
      gk.diveTargetY = predictedY;
      gk.doveForShot = ball.shotId; // set for this shot even after the dive ends
      gk.diving = 0.7;
      gk.facing = a;
    }
  }
}

// The human controls the nearest outfielder to the ball on their team; the game
// re-picks on a pass, a turnover, or when another player gets clearly closer.
export function pickControlledPlayer(team, ball) {
  let best = null;
  let bestD = Infinity;
  for (const p of team.players) {
    if (p.role === 'GK') continue;
    const d = dist(p.x, p.y, ball.x, ball.y);
    if (d < bestD) { bestD = d; best = p; }
  }
  return best;
}
