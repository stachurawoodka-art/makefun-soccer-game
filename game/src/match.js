// Match state machine: menu, countdown, play, goal celebration, half-time,
// full-time, and every restart (kickoff, throw-in, corner, goal kick, free kick).
// Also owns the score, the clock, live stats and man-of-the-match. Pure logic:
// no canvas, no DOM, so the Node self-test runs whole matches through it.

import {
  BALL_R, CLUBS, FORMATIONS, GOAL_DEPTH, GOAL_MOUTH, HALF_SECONDS, PITCH, PLAYER_R,
  goalMouthBottom, goalMouthTop, pitchCenterX, pitchCenterY,
} from './config.js';
import { RNG, clamp, dist, formatClock } from './rng.js';
import { buildSquad, formationSpot } from './players.js';
import {
  crossedGoalLine, doPass, doShoot, dribbleBall, givePossession,
  looseBall, makeBall, outOfBounds, playerSpeed, separatePlayers, stepLooseBall,
} from './physics.js';
import { aiGoalkeeperTick, aiOutfieldTick, pickControlledPlayer, pickPassTarget, steerPlayer } from './ai.js';

export const MATCH_SEED = 20261207;

export class Match {
  constructor(opts = {}) {
    this.seed = opts.seed ?? MATCH_SEED;
    this.rng = new RNG(this.seed);
    this.autoPlay = !!opts.autoPlay; // test mode: the human side is AI-driven too
    this.homeClubIndex = opts.homeClub ?? 0;
    this.awayClubIndex = opts.awayClub ?? 1;
    this.formationIndex = opts.formation ?? 0;
    this.state = 'menu'; // menu | countdown | play | goal | halftime | fulltime
    this.stateTimer = 0;
    this.half = 1;
    this.clock = 0;
    this.score = [0, 0];
    this.freeze = 0; // set-piece pause inside 'play'
    this.freezeLabel = '';
    this.freezeTeam = 0;
    this.teams = [];
    this.ball = makeBall();
    this.controlled = null;
    this.stats = this.freshStats();
    this.scorers = [];
    this.lastPass = null; // { passer, clock } for assists
    this.events = []; // ticker lines, newest last
    this.sfx = []; // sound names for main.js to play: whistle, kick, goal, save, click
    this.crowdExcite = 0;
    this.confetti = [];
    this.goalScorer = null;
    this.goalTeam = 0;
    this.motm = null;
    this.kickoffTeam = 0;
    this.buildTeams();
  }

  freshStats() {
    return {
      shots: [0, 0], onTarget: [0, 0], passes: [0, 0],
      possession: [0, 0], fouls: [0, 0], corners: [0, 0], throwins: [0, 0],
    };
  }

  buildTeams() {
    const home = buildSquad(this.homeClubIndex, this.seed);
    const away = buildSquad(this.awayClubIndex, this.seed + 77);
    this.teams = [home, away].map((squad, team) => {
      squad.players.forEach((p, i) => {
        p.team = team;
        p.formationIndex = i;
        p.goals = 0; p.assists = 0; p.shots = 0; p.tackles = 0; p.passes = 0;
      });
      return {
        squad,
        players: squad.players,
        formationIndex: this.formationIndex,
        club: squad.club,
        score: 0,
      };
    });
  }

  allPlayers() { return [...this.teams[0].players, ...this.teams[1].players]; }

  // ---- menu ---------------------------------------------------------------
  selectHome(i) {
    if (i === this.awayClubIndex) this.awayClubIndex = this.homeClubIndex;
    this.homeClubIndex = i;
    this.buildTeams();
    this.sfx.push('click');
  }
  selectAway(i) {
    if (i === this.homeClubIndex) this.homeClubIndex = this.awayClubIndex;
    this.awayClubIndex = i;
    this.buildTeams();
    this.sfx.push('click');
  }
  cycleFormation(dir) {
    this.formationIndex = (this.formationIndex + dir + FORMATIONS.length) % FORMATIONS.length;
    this.teams.forEach((t) => { t.formationIndex = this.formationIndex; });
    this.sfx.push('click');
  }

  startMatch() {
    this.score = [0, 0];
    this.stats = this.freshStats();
    this.scorers = [];
    this.half = 1;
    this.clock = 0;
    this.kickoffTeam = 0;
    this.motm = null;
    this.confetti = [];
    this.events = [`Kick-off — ${this.teams[0].club.name} vs ${this.teams[1].club.name}`];
    this.resetPositions(0);
    this.state = 'countdown';
    this.stateTimer = 2.4;
    this.sfx.push('whistle');
  }

  resetPositions(kickoffTeam) {
    this.kickoffTeam = kickoffTeam;
    const formation = FORMATIONS[this.formationIndex];
    for (let t = 0; t < 2; t++) {
      const home = t === 0;
      this.teams[t].players.forEach((p, i) => {
        const spot = formationSpot(formation, i, home);
        p.x = spot.x; p.y = spot.y;
        p.vx = 0; p.vy = 0;
        p.stamina = 100;
        p.facing = home ? 0 : Math.PI;
        p.hasBall = false;
        p.diving = 0;
        p.aiTimer = this.rng.range(0, 0.3);
      });
    }
    // Kickoff goes to the centre forward of the kicking team.
    const fw = this.teams[kickoffTeam].players[3];
    this.ball = makeBall();
    this.ball.x = pitchCenterX();
    this.ball.y = pitchCenterY();
    givePossession(this.ball, fw);
    fw.x = pitchCenterX() + (kickoffTeam === 0 ? -20 : 20);
    fw.y = pitchCenterY();
    this.controlled = pickControlledPlayer(this.teams[0], this.ball);
    this.freeze = 0;
  }

  // ---- events from the AI / physics ---------------------------------------
  onShot(p) {
    this.stats.shots[p.team] += 1;
    this.ball.isShot = true;
    this.ball.shotTeam = p.team;
    this.ball.shotId = (this.ball.shotId || 0) + 1;
    this.sfx.push('kick');
  }
  onPass(p, target) {
    this.stats.passes[p.team] += 1;
    this.lastPass = { passer: p, clock: this.clock, half: this.half };
    this.sfx.push('kick');
  }
  onTackle(defender, carrier, result) {
    if (result === 'steal') {
      defender.tackles += 1;
      looseBall(this.ball, this.rng.spread() * 120, this.rng.spread() * 120, 0, defender.team);
      givePossession(this.ball, defender);
      this.controlled = pickControlledPlayer(this.teams[0], this.ball);
      this.events.push(`${defender.name} wins it back`);
      this.sfx.push('kick');
    } else if (result === 'foul') {
      this.stats.fouls[defender.team] += 1;
      this.events.push(`Foul! ${defender.name} brings down ${carrier.name}`);
      this.awardFreeKick(carrier);
    }
  }

  awardFreeKick(victim) {
    const team = victim.team;
    looseBall(this.ball, 0, 0, 0, team);
    givePossession(this.ball, victim);
    this.freeze = 1.1;
    this.freezeLabel = 'FREE KICK';
    this.freezeTeam = team;
    this.sfx.push('whistle');
  }

  // ---- goals ---------------------------------------------------------------
  onGoal(team, scorer) {
    this.score[team] += 1;
    this.teams[team].score = this.score[team];
    scorer.goals += 1;
    if (this.lastPass && this.lastPass.passer.team === team &&
        this.half === this.lastPass.half && this.clock - this.lastPass.clock < 8) {
      this.lastPass.passer.assists += 1;
    }
    this.scorers.push({ player: scorer, team, half: this.half, clock: this.clock });
    this.goalScorer = scorer;
    this.goalTeam = team;
    this.events.push(`GOAL! ${scorer.name} (${this.teams[team].club.name}) — ${this.score[0]}-${this.score[1]}`);
    this.state = 'goal';
    this.stateTimer = 3.2;
    this.crowdExcite = 1;
    this.spawnConfetti(team);
    this.sfx.push('goal');
    this.sfx.push('whistle');
  }

  spawnConfetti(team) {
    const color = this.teams[team].club.primary;
    for (let i = 0; i < 90; i++) {
      this.confetti.push({
        x: pitchCenterX() + this.rng.spread() * 500,
        y: PITCH.y + this.rng.range(0, 120),
        vx: this.rng.spread() * 90,
        vy: this.rng.range(40, 190),
        color: this.rng.chance(0.5) ? color : '#ffd23e',
        size: this.rng.range(3, 7),
        life: this.rng.range(1.2, 2.4),
      });
    }
  }

  endHalf() {
    if (this.half === 1) {
      this.half = 2;
      this.clock = 0;
      this.resetPositions(1);
      this.state = 'halftime';
      this.stateTimer = 5;
      this.events.push('Half-time — teams swap ends');
      this.sfx.push('whistle');
    } else {
      this.state = 'fulltime';
      this.stateTimer = 0;
      this.computeMotm();
      this.events.push(`Full-time — ${this.teams[0].club.name} ${this.score[0]}-${this.score[1]} ${this.teams[1].club.name}`);
      this.sfx.push('whistle');
    }
  }

  computeMotm() {
    let best = null;
    let bestScore = -Infinity;
    for (const p of this.allPlayers()) {
      const s = p.goals * 30 + p.assists * 18 + p.tackles * 4 + p.passes * 0.6 + p.shots * 2;
      if (s > bestScore) { bestScore = s; best = p; }
    }
    this.motm = best;
  }

  possessionPct(team) {
    const total = this.stats.possession[0] + this.stats.possession[1];
    if (total < 1) return team === 0 ? 50 : 50;
    return Math.round((this.stats.possession[team] / total) * 100);
  }

  clockText() {
    const base = this.half === 1 ? 0 : HALF_SECONDS;
    return formatClock(base + this.clock);
  }

  statusText() {
    switch (this.state) {
      case 'menu': return 'MENU';
      case 'countdown': return 'KICK-OFF';
      case 'goal': return 'GOAL!';
      case 'halftime': return 'HALF-TIME';
      case 'fulltime': return 'FULL-TIME';
      default: return this.freeze > 0 ? this.freezeLabel : 'LIVE';
    }
  }

  // ---- main tick ------------------------------------------------------------
  tick(dt, input) {
    // Confetti and crowd excitement decay in every state (visual only).
    this.crowdExcite = Math.max(0, this.crowdExcite - dt * 0.25);
    for (const c of this.confetti) {
      c.x += c.vx * dt; c.y += c.vy * dt; c.vy += 60 * dt; c.life -= dt;
    }
    this.confetti = this.confetti.filter((c) => c.life > 0 && c.y < PITCH.y + PITCH.h + 40);

    if (this.state === 'menu') return;
    if (this.state === 'countdown') {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) { this.state = 'play'; }
      return;
    }
    if (this.state === 'goal') {
      this.stateTimer -= dt;
      this.tickIdlePlayers(dt);
      if (this.stateTimer <= 0) {
        this.resetPositions(1 - this.goalTeam);
        this.state = 'play';
      }
      return;
    }
    if (this.state === 'halftime') {
      this.stateTimer -= dt;
      this.tickIdlePlayers(dt);
      if (this.stateTimer <= 0) {
        this.state = 'countdown';
        this.stateTimer = 2.0;
      }
      return;
    }
    if (this.state === 'fulltime') {
      this.tickIdlePlayers(dt);
      return;
    }
    // state === 'play'
    this.tickPlay(dt, input);
  }

  tickIdlePlayers(dt) {
    // Players drift back to their shape during stoppages; the ball stays put.
    for (const p of this.allPlayers()) {
      if (p.role === 'GK') continue;
      const anchor = { x: p.anchorX || p.x, y: p.anchorY || p.y };
      const d = dist(p.x, p.y, anchor.x, anchor.y);
      if (d > 8) {
        const sp = playerSpeed(p, false) * 0.5;
        const a = Math.atan2(anchor.y - p.y, anchor.x - p.x);
        p.x += Math.cos(a) * sp * dt;
        p.y += Math.sin(a) * sp * dt;
      }
    }
    separatePlayers(this.allPlayers());
  }

  tickPlay(dt, input) {
    if (this.freeze > 0) {
      this.freeze -= dt;
      return;
    }
    this.clock += dt;

    // Possession clock.
    if (this.ball.owner) {
      this.stats.possession[this.ball.owner.team] += dt;
    } else if (this.ball.lastTouch !== null && this.ball.lastTouch !== undefined) {
      this.stats.possession[this.ball.lastTouch] += dt * 0.5;
    }

    const all = this.allPlayers();
    // Record anchors for stoppage drift.
    for (const p of all) {
      if (!p.anchorX) {
        const formation = FORMATIONS[this.teams[p.team].formationIndex];
        const spot = formationSpot(formation, p.formationIndex, p.team === 0);
        p.anchorX = spot.x; p.anchorY = spot.y;
      }
    }

    // Human-controlled player (or AI when autoPlay is on).
    const home = this.teams[0];
    if (!this.controlled || this.controlled.role === 'GK') {
      this.controlled = pickControlledPlayer(home, this.ball);
    }
    if (this.controlled) {
      if (this.autoPlay) {
        aiOutfieldTick({ ball: this.ball, rng: this.rng, match: this }, this.controlled, dt);
      } else {
        this.tickControlled(this.controlled, dt, input);
      }
    }

    // Everyone else is AI.
    for (const p of all) {
      if (p === this.controlled) continue;
      if (p.role === 'GK') aiGoalkeeperTick({ ball: this.ball, rng: this.rng, match: this }, p, dt);
      else aiOutfieldTick({ ball: this.ball, rng: this.rng, match: this }, p, dt);
    }

    // Ball.
    if (this.ball.owner) {
      dribbleBall(this.ball, this.ball.owner);
    } else {
      stepLooseBall(this.ball, dt);
      // Pickups: nearest in-reach player takes a loose ball; a goalkeeper only
      // smothers a fast shot while diving, otherwise it beats him. A diving
      // goalkeeper reaches higher balls (z < 40) than a standing player (z < 26).
      let best = null;
      let bestD = Infinity;
      for (const p of all) {
        const reachZ = p.role === 'GK' && p.diving > 0 ? 40 : 26;
        if (this.ball.z >= reachZ) continue;
        if (dist(p.x, p.y, this.ball.x, this.ball.y) >= PLAYER_R + BALL_R + 9) continue;
        if (p === this.ball.coolOwner && this.ball.coolTicks > 0) continue;
        // A fast, rising shot flies over and past outfield players: only the
        // goalkeeper can stop it. Slow or rolling shots can be blocked.
        if (p.role !== 'GK' && this.ball.isShot) {
          const speed = Math.hypot(this.ball.vx, this.ball.vy);
          if (speed > 260 || this.ball.z > 12) continue;
        }
        if (p.role === 'GK' && this.ball.isShot) {
          const speed = Math.hypot(this.ball.vx, this.ball.vy);
          // A fast ball beats a keeper who never committed; one who dove for
          // this shot is set and can smother it.
          if (speed > 180 && p.diving <= 0 && p.doveForShot !== this.ball.shotId) continue;
        }
        const d = dist(p.x, p.y, this.ball.x, this.ball.y);
        if (d < bestD) { bestD = d; best = p; }
      }
      if (best) {
        if (best.role === 'GK' && this.ball.isShot) {
          this.stats.onTarget[this.ball.shotTeam] += 1;
          this.events.push(`Saved! ${best.name} denies the shot`);
          this.sfx.push('save');
        }
        givePossession(this.ball, best);
        this.ball.isShot = false;
        if (best.team === 0) this.controlled = best.role === 'GK' ? this.controlled : best;
      }
    }

    // Stamina: sprint drains, everything else recovers.
    for (const p of all) {
      if (p.sprinting && (p.vx !== 0 || p.vy !== 0)) p.stamina = Math.max(0, p.stamina - 20 * dt);
      else p.stamina = Math.min(100, p.stamina + 5.5 * dt);
      p.sprinting = false;
    }

    separatePlayers(all);
    for (const p of all) {
      p.x = clamp(p.x, PITCH.x - GOAL_DEPTH, PITCH.x + PITCH.w + GOAL_DEPTH);
      p.y = clamp(p.y, PITCH.y - 6, PITCH.y + PITCH.h + 6);
    }

    // Goal?
    const scored = crossedGoalLine(this.ball);
    if (scored !== 0) {
      const team = scored === 2 ? 0 : 1;
      if (this.ball.isShot) this.stats.onTarget[this.ball.shotTeam] += 1;
      const scorer = this.ball.owner || this.lastTouchPlayer(team);
      this.onGoal(team, scorer);
      return;
    }

    // Out of play?
    const oob = outOfBounds(this.ball);
    if (oob) {
      this.handleOutOfBounds(oob);
      return;
    }

    // Half over?
    if (this.clock >= HALF_SECONDS) {
      this.clock = HALF_SECONDS;
      this.endHalf();
    }
  }

  lastTouchPlayer(team) {
    // Fallback scorer: the nearest outfielder of the scoring team to the ball.
    let best = null;
    let bestD = Infinity;
    for (const p of this.teams[team].players) {
      if (p.role === 'GK') continue;
      const d = dist(p.x, p.y, this.ball.x, this.ball.y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best || this.teams[team].players[3];
  }

  handleOutOfBounds(kind) {
    const ball = this.ball;
    const last = ball.lastTouch === null || ball.lastTouch === undefined ? 0 : ball.lastTouch;
    const other = 1 - last;
    if (kind === 'goal-line') {
      const inMouth = ball.y > goalMouthTop() && ball.y < goalMouthBottom();
      const pastLeft = ball.x < PITCH.x;
      // Attacking team is the one moving toward that goal: if the ball went out
      // behind the left goal, the team attacking left is away (team 1).
      const attackingLeft = 1;
      const attackingTeam = pastLeft ? attackingLeft : 0;
      if (inMouth && ball.z >= 34) {
        // Over the bar: goal kick to the defending team.
        this.restartGoalKick(pastLeft ? 0 : 1);
      } else if (attackingTeam === last) {
        // Attacker's ball out behind the goal: goal kick.
        this.restartGoalKick(pastLeft ? 0 : 1);
      } else {
        // Defender touched it last: corner to the attackers.
        this.stats.corners[attackingTeam] += 1;
        this.restartCorner(attackingTeam, pastLeft);
      }
      return;
    }
    // Touchline: throw-in to the team that did not touch it last.
    this.stats.throwins[other] += 1;
    const tx = clamp(ball.x, PITCH.x + 10, PITCH.x + PITCH.w - 10);
    const ty = kind === 'touch-top' ? PITCH.y + 8 : PITCH.y + PITCH.h - 8;
    this.restartWithBall(other, tx, ty, 'THROW-IN');
  }

  restartGoalKick(defendingTeam) {
    const gx = defendingTeam === 0 ? PITCH.x + 40 : PITCH.x + PITCH.w - 40;
    this.restartWithBall(defendingTeam, gx, pitchCenterY(), 'GOAL KICK');
  }

  restartCorner(attackingTeam, pastLeft) {
    const cx = pastLeft ? PITCH.x + 14 : PITCH.x + PITCH.w - 14;
    const cy = this.ball.y < pitchCenterY() ? PITCH.y + 14 : PITCH.y + PITCH.h - 14;
    this.restartWithBall(attackingTeam, cx, cy, 'CORNER');
  }

  restartWithBall(team, x, y, label) {
    const taker = this.nearestOutfielder(team, x, y);
    looseBall(this.ball, 0, 0, 0, team);
    this.ball.x = x; this.ball.y = y; this.ball.z = 0;
    givePossession(this.ball, taker);
    taker.x = x; taker.y = y;
    this.freeze = 1.0;
    this.freezeLabel = label;
    this.freezeTeam = team;
    this.events.push(`${label} — ${this.teams[team].club.name}`);
    this.sfx.push('whistle');
  }

  nearestOutfielder(team, x, y) {
    let best = null;
    let bestD = Infinity;
    for (const p of this.teams[team].players) {
      if (p.role === 'GK') continue;
      const d = dist(p.x, p.y, x, y);
      if (d < bestD) { bestD = d; best = p; }
    }
    return best;
  }

  // Human input drives the controlled player.
  tickControlled(p, dt, input) {
    let mx = 0;
    let my = 0;
    if (input.left) mx -= 1;
    if (input.right) mx += 1;
    if (input.up) my -= 1;
    if (input.down) my += 1;
    const moving = mx !== 0 || my !== 0;
    const wantSprint = input.sprint && p.stamina > 12;
    if (moving) {
      const len = Math.hypot(mx, my);
      const sp = playerSpeed(p, wantSprint);
      p.vx = (mx / len) * sp;
      p.vy = (my / len) * sp;
      p.facing = Math.atan2(my, mx);
      p.sprinting = wantSprint;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    } else {
      p.vx *= 0.7; p.vy *= 0.7;
    }

    if (this.ball.owner === p) {
      if (input.passPressed) {
        const target = pickPassTarget(p, this.teams[0].players, this.teams[1].players, this.ball);
        if (target) {
          doPass(this.ball, p, target, this.rng);
          this.onPass(p, target);
          this.controlled = target;
        }
        input.passPressed = false;
      } else if (input.shootPressed) {
        doShoot(this.ball, p, this.rng);
        this.onShot(p);
        input.shootPressed = false;
      }
    } else {
      input.passPressed = false;
      input.shootPressed = false;
      // Chasing a loose ball: switch control to whoever can get it.
      if (!this.ball.owner) {
        const best = pickControlledPlayer(this.teams[0], this.ball);
        if (best && best !== this.controlled) this.controlled = best;
      }
    }
  }
}
