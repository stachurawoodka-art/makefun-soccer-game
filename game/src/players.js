// Squad building: 5 players per club (1 goalkeeper + 4 outfield), each with a name,
// a shirt number, 5 skill ratings and stamina. Squads are built from a seeded RNG,
// so the same club always fields the same players with the same ratings.

import { CLUBS, FIRST_NAMES, LAST_NAMES, PITCH, SKILL_NAMES } from './config.js';
import { RNG, clamp } from './rng.js';

const ROLES = ['GK', 'DF', 'DF', 'MF', 'FW'];
const NUMBERS = [1, 2, 4, 7, 10];

function rollSkill(rng, base, spread) {
  return clamp(Math.round(base + rng.spread() * spread), 52, 96);
}

// Build one player's 5 skills. Outfield players lean on their role; keepers lean on
// reactions (PAC) and tackling reach (TAC) which the dive code reads as reflexes.
export function buildPlayerSkills(rng, role) {
  const s = {};
  if (role === 'GK') {
    s.PAC = rollSkill(rng, 78, 9);
    s.PAS = rollSkill(rng, 62, 9);
    s.SHO = rollSkill(rng, 48, 8);
    s.TAC = rollSkill(rng, 80, 9);
    s.STA = rollSkill(rng, 86, 6);
  } else if (role === 'DF') {
    s.PAC = rollSkill(rng, 72, 9);
    s.PAS = rollSkill(rng, 70, 9);
    s.SHO = rollSkill(rng, 58, 9);
    s.TAC = rollSkill(rng, 82, 8);
    s.STA = rollSkill(rng, 80, 8);
  } else if (role === 'MF') {
    s.PAC = rollSkill(rng, 76, 9);
    s.PAS = rollSkill(rng, 84, 8);
    s.SHO = rollSkill(rng, 72, 9);
    s.TAC = rollSkill(rng, 70, 9);
    s.STA = rollSkill(rng, 82, 8);
  } else {
    s.PAC = rollSkill(rng, 86, 8);
    s.PAS = rollSkill(rng, 74, 9);
    s.SHO = rollSkill(rng, 86, 8);
    s.TAC = rollSkill(rng, 58, 9);
    s.STA = rollSkill(rng, 76, 9);
  }
  return s;
}

export function skillOverall(skills) {
  let total = 0;
  for (const k of SKILL_NAMES) total += skills[k];
  return Math.round(total / SKILL_NAMES.length);
}

export function buildSquad(clubIndex, seed) {
  const rng = new RNG(seed + clubIndex * 1013);
  const club = CLUBS[clubIndex];
  const usedNames = new Set();
  const players = ROLES.map((role, i) => {
    let name = '';
    for (let tries = 0; tries < 40 && !name; tries++) {
      const cand = `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)}`;
      if (!usedNames.has(cand)) { name = cand; usedNames.add(cand); }
    }
    if (!name) name = `${rng.pick(FIRST_NAMES)} ${rng.pick(LAST_NAMES)} ${i + 1}`;
    const skills = buildPlayerSkills(rng, role);
    return {
      id: clubIndex * 10 + i,
      clubIndex,
      role,
      number: NUMBERS[i],
      name,
      shortName: name.split(' ')[1] || name,
      skills,
      overall: skillOverall(skills),
      // Live state, reset every match:
      x: 0, y: 0, vx: 0, vy: 0,
      stamina: 100,
      sprinting: false,
      facing: 0,
      hasBall: false,
      goals: 0, assists: 0, shots: 0, tackles: 0, passes: 0,
      anchorX: 0, anchorY: 0,
      aiTargetX: 0, aiTargetY: 0,
      aiTimer: 0,
      diveX: 0, diveY: 0, diving: 0,
    };
  });
  return { club, players };
}

// Where a player stands at kickoff for a formation, in world coordinates.
// home attacks to the right; away attacks to the left (mirrored).
export function formationSpot(formation, index, home) {
  if (index === 0) {
    // Goalkeeper, just off the goal line.
    const gx = home ? PITCH.x + 26 : PITCH.x + PITCH.w - 26;
    return { x: gx, y: PITCH.y + PITCH.h / 2 };
  }
  const spot = formation.spots[index - 1];
  // Spots are fractions of a team's own half (0 = own goal line, 1 = halfway).
  // Home's half runs left-to-right; away's is mirrored around the centre.
  const x = home
    ? PITCH.x + (PITCH.w / 2) * spot[0]
    : PITCH.x + PITCH.w - (PITCH.w / 2) * spot[0];
  const y = PITCH.y + PITCH.h * spot[1];
  return { x, y };
}
