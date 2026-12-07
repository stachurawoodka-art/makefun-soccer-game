// Deterministic screenshot scenes (?shot=kickoff|attack|goal|fulltime). Each one
// builds the same match from the same seed and hand-places the players, so the
// same URL always renders the same frame. Every scene shows the pitch, both
// goals, both teams, the ball, the scoreboard and the clock.

import { PITCH, pitchCenterY } from './config.js';
import { Match } from './match.js';
import { givePossession, looseBall } from './physics.js';

function fillStats(match, shots, onTarget, passes, poss, fouls, corners) {
  match.stats.shots = [shots[0], shots[1]];
  match.stats.onTarget = [onTarget[0], onTarget[1]];
  match.stats.passes = [passes[0], passes[1]];
  match.stats.possession = [poss[0], poss[1]];
  match.stats.fouls = [fouls[0], fouls[1]];
  match.stats.corners = [corners[0], corners[1]];
}

function place(match, team, index, x, y) {
  const p = match.teams[team].players[index];
  p.x = x; p.y = y;
  p.vx = 0; p.vy = 0;
  return p;
}

function kickoffScene() {
  const match = new Match({ homeClub: 0, awayClub: 1, formation: 0, seed: 20261207 });
  match.startMatch();
  match.state = 'play';
  match.clock = 7;
  match.events = ['Kick-off — Dawn Rovers vs Harbor City', 'Dawn Rovers win the toss and attack right'];
  return match;
}

function attackScene() {
  const match = new Match({ homeClub: 0, awayClub: 4, formation: 1, seed: 20261207 });
  match.startMatch();
  match.state = 'play';
  match.half = 2;
  match.clock = 72; // 04:12 on the clock
  match.score = [1, 0];
  match.teams[0].score = 1;
  const fw = match.teams[0].players[3];
  fw.goals = 1;
  match.scorers = [{ player: fw, team: 0, half: 1, clock: 96 }];
  fillStats(match, [6, 3], [3, 1], [48, 39], [96, 71], [1, 2], [2, 1]);
  // Home attack building on the right; away back line scrambling.
  const ballCarrier = place(match, 0, 3, 836, 372);
  place(match, 0, 0, PITCH.x + 26, pitchCenterY());
  place(match, 0, 1, 640, 210);
  place(match, 0, 2, 690, 540);
  place(match, 0, 4, 780, 470);
  place(match, 1, 0, PITCH.x + PITCH.w - 30, pitchCenterY() - 20);
  place(match, 1, 1, 880, 320);
  place(match, 1, 2, 900, 440);
  place(match, 1, 3, 760, 300);
  place(match, 1, 4, 700, 620);
  ballCarrier.facing = 0;
  givePossession(match.ball, ballCarrier);
  match.ball.x = 852; match.ball.y = 372;
  match.controlled = ballCarrier;
  match.events = [
    `GOAL! ${fw.name} (Dawn Rovers) — 1-0`,
    'Dawn Rovers pressing high — Royal Meridian under pressure',
  ];
  return match;
}

function goalScene() {
  const match = new Match({ homeClub: 0, awayClub: 1, formation: 0, seed: 20261207 });
  match.startMatch();
  match.state = 'goal';
  match.stateTimer = 2.2;
  match.half = 2;
  match.clock = 151; // 05:31
  match.score = [2, 1];
  match.teams[0].score = 2;
  match.teams[1].score = 1;
  const scorer = match.teams[0].players[3];
  scorer.goals = 2;
  const other = match.teams[1].players[3];
  other.goals = 1;
  match.scorers = [
    { player: scorer, team: 0, half: 1, clock: 96 },
    { player: other, team: 1, half: 2, clock: 41 },
    { player: scorer, team: 0, half: 2, clock: 151 },
  ];
  fillStats(match, [11, 7], [6, 3], [86, 74], [164, 138], [3, 4], [4, 2]);
  match.goalScorer = scorer;
  match.goalTeam = 0;
  match.crowdExcite = 1;
  match.spawnConfetti(0);
  // The ball is in the net, clearly inside the goal mouth.
  looseBall(match.ball, 0, 0, 0, 0);
  match.ball.x = PITCH.x + PITCH.w - 8;
  match.ball.y = pitchCenterY() - 12;
  match.ball.z = 0;
  place(match, 0, 3, 880, 330);
  place(match, 0, 4, 830, 430);
  place(match, 0, 1, 700, 250);
  place(match, 0, 2, 660, 560);
  place(match, 0, 0, PITCH.x + 26, pitchCenterY());
  place(match, 1, 0, PITCH.x + PITCH.w - 44, pitchCenterY() + 60);
  place(match, 1, 1, 900, 300);
  place(match, 1, 2, 920, 470);
  place(match, 1, 3, 800, 380);
  place(match, 1, 4, 720, 640);
  match.controlled = match.teams[0].players[3];
  match.events = [
    `GOAL! ${scorer.name} (Dawn Rovers) — 2-1`,
    'The crowd is on its feet at Derby Dawn!',
  ];
  return match;
}

function fulltimeScene() {
  const match = new Match({ homeClub: 0, awayClub: 4, formation: 1, seed: 20261207 });
  match.startMatch();
  match.state = 'fulltime';
  match.half = 2;
  match.clock = 180;
  match.score = [3, 2];
  match.teams[0].score = 3;
  match.teams[1].score = 2;
  const homeFw = match.teams[0].players[3];
  const homeMf = match.teams[0].players[4];
  const awayFw = match.teams[1].players[3];
  const awayMf = match.teams[1].players[4];
  homeFw.goals = 2; homeFw.assists = 1; homeFw.shots = 5; homeFw.passes = 31;
  homeMf.goals = 1; homeMf.assists = 2; homeMf.passes = 44; homeMf.tackles = 6;
  awayFw.goals = 2; awayFw.shots = 6; awayFw.passes = 26;
  awayMf.goals = 0; awayMf.assists = 2; awayMf.passes = 38;
  match.teams[0].players[1].tackles = 9;
  match.teams[0].players[2].tackles = 7;
  match.scorers = [
    { player: homeFw, team: 0, half: 1, clock: 96 },
    { player: awayFw, team: 1, half: 1, clock: 142 },
    { player: homeMf, team: 0, half: 2, clock: 33 },
    { player: awayFw, team: 1, half: 2, clock: 88 },
    { player: homeFw, team: 0, half: 2, clock: 164 },
  ];
  fillStats(match, [13, 11], [7, 5], [112, 98], [196, 164], [4, 6], [5, 3]);
  match.computeMotm();
  // Players scattered after the whistle; the ball rests at the centre spot.
  place(match, 0, 3, 560, 330);
  place(match, 0, 4, 480, 470);
  place(match, 0, 1, 300, 220);
  place(match, 0, 2, 340, 580);
  place(match, 0, 0, PITCH.x + 26, pitchCenterY());
  place(match, 1, 3, 700, 380);
  place(match, 1, 4, 760, 520);
  place(match, 1, 1, 860, 240);
  place(match, 1, 2, 900, 600);
  place(match, 1, 0, PITCH.x + PITCH.w - 26, pitchCenterY());
  looseBall(match.ball, 0, 0, 0, 0);
  match.ball.x = PITCH.x + PITCH.w / 2;
  match.ball.y = pitchCenterY();
  match.controlled = homeFw;
  match.events = [
    `GOAL! ${homeFw.name} (Dawn Rovers) — 3-2`,
    'Full-time — Dawn Rovers 3-2 Royal Meridian',
  ];
  return match;
}

export const SHOT_SCENES = ['kickoff', 'attack', 'goal', 'fulltime'];

export function setupShotScene(name) {
  switch (name) {
    case 'kickoff': return kickoffScene();
    case 'attack': return attackScene();
    case 'goal': return goalScene();
    case 'fulltime': return fulltimeScene();
    default: return kickoffScene();
  }
}
