// HUD and screens: the scoreboard bar, the live-stats panel, the formation strip,
// the minimap, the controls footer, goal / half-time / full-time banners, the club
// select menu and the full-time report. Everything is drawn on the same canvas.

import {
  CANVAS_H, CANVAS_W, CLUBS, FORMATIONS, FOOTER_H, HUD_H, PANEL_W, PANEL_X,
  PITCH, SKILL_NAMES,
} from './config.js';
import { formatClock } from './rng.js';

const FONT = 'system-ui, sans-serif';

function text(ctx, s, x, y, size, color, weight = 'bold', align = 'left') {
  ctx.font = `${weight} ${size}px ${FONT}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}

function chip(ctx, label, x, y, w, h, bg, color) {
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 6);
  ctx.fill();
  text(ctx, label, x + w / 2, y + h / 2 + 0.5, 11, color, 'bold', 'center');
}

// ---- scoreboard ------------------------------------------------------------
export function drawScoreboard(ctx, match) {
  const home = match.teams[0];
  const away = match.teams[1];
  // Bar.
  const g = ctx.createLinearGradient(0, 0, 0, HUD_H);
  g.addColorStop(0, 'rgba(10,14,32,0.96)');
  g.addColorStop(1, 'rgba(24,30,58,0.96)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, CANVAS_W, HUD_H);
  ctx.fillStyle = 'rgba(253,224,71,0.9)';
  ctx.fillRect(0, HUD_H - 3, CANVAS_W, 3);

  // Title block.
  text(ctx, 'DERBY DAWN', 18, 22, 21, '#fde047', 'bold');
  text(ctx, '8 CLUBS · 6 FORMATIONS · 5 SKILLS', 18, 46, 10, '#94a3b8', 'bold');

  // Centre scoreboard.
  const cx = CANVAS_W / 2;
  const bw = 520;
  const bx = cx - bw / 2;
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.roundRect(bx, 8, bw, HUD_H - 16, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Home side: chip, then name right-aligned clear of the score.
  ctx.fillStyle = home.club.primary;
  ctx.beginPath();
  ctx.roundRect(bx + 8, 18, 26, 26, 5);
  ctx.fill();
  text(ctx, home.club.short, bx + 21, 31.5, 11, '#ffffff', 'bold', 'center');
  text(ctx, home.club.name.toUpperCase(), cx - 78, 31, 13, '#ffffff', 'bold', 'right');
  text(ctx, String(match.score[0]), cx - 54, 32, 30, '#ffffff', 'bold', 'center');
  // Clock.
  text(ctx, match.clockText(), cx, 24, 22, '#fde047', 'bold', 'center');
  text(ctx, `${match.statusText()} · HALF ${match.half}/2`, cx, 47, 10, '#cbd5e1', 'bold', 'center');
  // Away side.
  text(ctx, String(match.score[1]), cx + 54, 32, 30, '#ffffff', 'bold', 'center');
  text(ctx, away.club.name.toUpperCase(), cx + 78, 31, 13, '#ffffff', 'bold');
  ctx.fillStyle = away.club.primary;
  ctx.beginPath();
  ctx.roundRect(bx + bw - 34, 18, 26, 26, 5);
  ctx.fill();
  text(ctx, away.club.short, bx + bw - 21, 31.5, 11, '#ffffff', 'bold', 'center');

  // Right-hand match tag: competition + live dot.
  const rx = CANVAS_W - 18;
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(rx - 108, 22, 5, 0, Math.PI * 2);
  ctx.fill();
  text(ctx, 'LIVE', rx - 96, 22, 12, '#fca5a5', 'bold');
  text(ctx, 'DERBY DAWN LEAGUE · MD 1', rx, 46, 10, '#94a3b8', 'bold', 'right');
}

// ---- right panel -----------------------------------------------------------
export function drawSidePanel(ctx, match) {
  const x = PANEL_X;
  const w = PANEL_W;
  const y0 = HUD_H + 8;
  const y1 = CANVAS_H - FOOTER_H - 8;
  ctx.fillStyle = 'rgba(10,14,32,0.88)';
  ctx.beginPath();
  ctx.roundRect(x, y0, w, y1 - y0, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();

  let y = y0 + 14;
  const px = x + 14;
  const pw = w - 28;

  // Live stats.
  text(ctx, 'LIVE STATS', px, y, 12, '#fde047');
  y += 18;
  const s = match.stats;
  const rows = [
    ['SHOTS', s.shots[0], s.shots[1]],
    ['ON TARGET', s.onTarget[0], s.onTarget[1]],
    ['PASSES', s.passes[0], s.passes[1]],
    ['FOULS', s.fouls[0], s.fouls[1]],
    ['CORNERS', s.corners[0], s.corners[1]],
  ];
  for (const [label, a, b] of rows) {
    text(ctx, label, px, y, 11, '#cbd5e1');
    text(ctx, String(a), px + pw / 2, y, 12, '#ffffff', 'bold', 'center');
    text(ctx, String(b), px + pw - 6, y, 12, '#ffffff', 'bold', 'right');
    y += 19;
  }
  // Possession bar.
  y += 4;
  text(ctx, 'POSSESSION', px, y, 11, '#cbd5e1');
  y += 12;
  const pct = match.possessionPct(0);
  ctx.fillStyle = match.teams[1].club.primary;
  ctx.fillRect(px, y, pw, 12);
  ctx.fillStyle = match.teams[0].club.primary;
  ctx.fillRect(px, y, (pw * pct) / 100, 12);
  ctx.strokeStyle = 'rgba(255,255,255,0.4)';
  ctx.strokeRect(px, y, pw, 12);
  text(ctx, `${pct}%`, px + 4, y + 6, 10, '#ffffff', 'bold');
  text(ctx, `${100 - pct}%`, px + pw - 4, y + 6, 10, '#ffffff', 'bold', 'right');
  y += 28;

  // Squad: home players with stamina and ratings.
  text(ctx, `${match.teams[0].club.name.toUpperCase()} — SQUAD`, px, y, 12, '#fde047');
  y += 16;
  for (const p of match.teams[0].players) {
    const isCtrl = match.controlled === p;
    if (isCtrl) {
      ctx.fillStyle = 'rgba(253,224,71,0.16)';
      ctx.beginPath();
      ctx.roundRect(px - 4, y - 9, pw + 8, 30, 6);
      ctx.fill();
    }
    text(ctx, `#${p.number}`, px, y, 11, '#94a3b8');
    text(ctx, `${p.name}${isCtrl ? '  ▶ YOU' : ''}`, px + 30, y, 11, isCtrl ? '#fde047' : '#ffffff');
    text(ctx, String(p.overall), px + pw, y, 11, '#fde047', 'bold', 'right');
    // Stamina bar + top skill.
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.fillRect(px + 30, y + 8, 120, 5);
    ctx.fillStyle = p.stamina > 35 ? '#4ade80' : '#f87171';
    ctx.fillRect(px + 30, y + 8, 120 * (p.stamina / 100), 5);
    const topSkill = SKILL_NAMES.reduce((a, b) => (p.skills[a] >= p.skills[b] ? a : b));
    text(ctx, `${topSkill} ${p.skills[topSkill]}`, px + 156, y + 10, 9, '#94a3b8');
    y += 30;
  }
  y += 4;

  // Formation strip.
  text(ctx, 'FORMATION', px, y, 12, '#fde047');
  y += 16;
  for (let i = 0; i < FORMATIONS.length; i++) {
    const f = FORMATIONS[i];
    const active = match.teams[0].formationIndex === i;
    chip(ctx, f.name, px, y, pw, 20, active ? '#fde047' : 'rgba(255,255,255,0.10)', active ? '#0f172a' : '#e2e8f0');
    y += 24;
  }
  y += 6;

  // Minimap.
  text(ctx, 'MINIMAP', px, y, 12, '#fde047');
  y += 8;
  const mw = pw;
  const mh = 132;
  const scaleX = mw / PITCH.w;
  const scaleY = mh / PITCH.h;
  ctx.fillStyle = '#1d7a33';
  ctx.fillRect(px, y, mw, mh);
  ctx.strokeStyle = 'rgba(255,255,255,0.8)';
  ctx.lineWidth = 1;
  ctx.strokeRect(px, y, mw, mh);
  ctx.beginPath();
  ctx.moveTo(px + mw / 2, y);
  ctx.lineTo(px + mw / 2, y + mh);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(px + mw / 2, y + mh / 2, 12, 0, Math.PI * 2);
  ctx.stroke();
  for (const team of match.teams) {
    for (const p of team.players) {
      ctx.fillStyle = team.club.primary;
      ctx.beginPath();
      ctx.arc(px + (p.x - PITCH.x) * scaleX, y + (p.y - PITCH.y) * scaleY, p.role === 'GK' ? 3.5 : 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(px + (match.ball.x - PITCH.x) * scaleX, y + (match.ball.y - PITCH.y) * scaleY, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
}

// ---- footer ------------------------------------------------------------------
export function drawFooter(ctx, match) {
  const y0 = CANVAS_H - FOOTER_H;
  ctx.fillStyle = 'rgba(10,14,32,0.96)';
  ctx.fillRect(0, y0, CANVAS_W, FOOTER_H);
  ctx.fillStyle = 'rgba(253,224,71,0.9)';
  ctx.fillRect(0, y0, CANVAS_W, 3);
  const hints = [
    ['WASD / ←↑→↓', 'MOVE'], ['J', 'PASS'], ['K', 'SHOOT'], ['SHIFT', 'SPRINT'],
    ['SPACE', 'PAUSE'], ['R', 'RESTART'], ['M', 'MUTE'], ['1–8', 'CLUBS'],
  ];
  let x = 18;
  for (const [key, label] of hints) {
    ctx.font = `bold 11px ${FONT}`;
    const w = ctx.measureText(key).width + 14;
    ctx.fillStyle = 'rgba(255,255,255,0.14)';
    ctx.beginPath();
    ctx.roundRect(x, y0 + 18, w, 22, 5);
    ctx.fill();
    text(ctx, key, x + w / 2, y0 + 29, 11, '#ffffff', 'bold', 'center');
    x += w + 6;
    text(ctx, label, x, y0 + 29, 10, '#94a3b8', 'bold');
    x += ctx.measureText(label).width + 18;
  }
  // Latest event ticker, right side.
  const last = match.events[match.events.length - 1] || '';
  text(ctx, `▶ ${last}`, CANVAS_W - 18, y0 + 29, 11, '#fde047', 'bold', 'right');
}

// ---- banners -----------------------------------------------------------------
function banner(ctx, title, sub, color) {
  const w = 620;
  const h = 92;
  const x = (CANVAS_W - PANEL_W - w) / 2 + 8;
  const y = 150;
  ctx.fillStyle = 'rgba(10,14,32,0.92)';
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 14);
  ctx.fill();
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.stroke();
  text(ctx, title, x + w / 2, y + 32, 34, color, 'bold', 'center');
  text(ctx, sub, x + w / 2, y + 66, 14, '#e2e8f0', 'bold', 'center');
}

export function drawGoalBanner(ctx, match) {
  const scorer = match.goalScorer;
  const club = match.teams[match.goalTeam].club;
  banner(ctx, '⚽ GOAL!', `${scorer.name} scores for ${club.name} — ${match.score[0]} : ${match.score[1]}`, club.primary);
}

export function drawFreezeBanner(ctx, match) {
  const club = match.teams[match.freezeTeam].club;
  banner(ctx, match.freezeLabel, `${club.name} take the restart`, '#fde047');
}

export function drawCountdownBanner(ctx, match) {
  const n = Math.ceil(match.stateTimer / 0.8);
  banner(ctx, n > 0 ? String(n) : 'KICK-OFF!', `${match.teams[match.kickoffTeam].club.name} to kick off`, '#fde047');
}

export function drawHalftimeBanner(ctx, match) {
  banner(ctx, 'HALF-TIME', `${match.teams[0].club.name} ${match.score[0]} — ${match.score[1]} ${match.teams[1].club.name} · second half next`, '#7dd3fc');
}

export function drawPausedBanner(ctx) {
  banner(ctx, 'PAUSED', 'SPACE to resume · R to restart the match', '#fde047');
}

// ---- menu --------------------------------------------------------------------
export function drawMenu(ctx, match) {
  // Dim the pitch behind the menu, then the title card.
  ctx.fillStyle = 'rgba(5,8,20,0.72)';
  ctx.fillRect(0, HUD_H, CANVAS_W - PANEL_W, CANVAS_H - HUD_H - FOOTER_H);
  const cx = (CANVAS_W - PANEL_W) / 2;
  text(ctx, 'DERBY DAWN', cx, 150, 54, '#fde047', 'bold', 'center');
  text(ctx, '8 CLUBS · 6 FORMATIONS · 5 SKILLS · 3-MINUTE HALVES', cx, 192, 15, '#e2e8f0', 'bold', 'center');
  text(ctx, 'Top-down 5-a-side football — pass, press, shoot, win the derby.', cx, 216, 13, '#94a3b8', 'bold', 'center');

  // Club pickers.
  const cardW = 470;
  const cardH = 250;
  const cy = 250;
  for (const [side, label, selected] of [
    [0, 'YOUR CLUB  (click or press 1–8)', match.homeClubIndex],
    [1, 'OPPONENT  (click a club on the right)', match.awayClubIndex],
  ]) {
    const x = side === 0 ? cx - cardW - 12 : cx + 12;
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.beginPath();
    ctx.roundRect(x, cy, cardW, cardH, 12);
    ctx.fill();
    text(ctx, label, x + 16, cy + 22, 12, '#fde047');
    for (let i = 0; i < CLUBS.length; i++) {
      const c = CLUBS[i];
      const iy = cy + 44 + i * 24;
      const active = selected === i;
      if (active) {
        ctx.fillStyle = 'rgba(253,224,71,0.18)';
        ctx.beginPath();
        ctx.roundRect(x + 8, iy - 11, cardW - 16, 22, 6);
        ctx.fill();
      }
      ctx.fillStyle = c.primary;
      ctx.beginPath();
      ctx.roundRect(x + 16, iy - 9, 18, 18, 4);
      ctx.fill();
      text(ctx, c.short, x + 25, iy + 0.5, 9, '#ffffff', 'bold', 'center');
      text(ctx, `${i + 1}. ${c.name}`, x + 44, iy, 13, active ? '#fde047' : '#ffffff');
      text(ctx, c.town, x + cardW - 16, iy, 11, '#94a3b8', 'bold', 'right');
    }
  }
  // Formation picker + kick-off button.
  const fy = cy + cardH + 22;
  text(ctx, 'FORMATION', cx, fy, 12, '#fde047', 'center');
  let fx = cx - (FORMATIONS.length * 132) / 2;
  for (let i = 0; i < FORMATIONS.length; i++) {
    const active = match.formationIndex === i;
    chip(ctx, FORMATIONS[i].name, fx, fy + 12, 124, 26, active ? '#fde047' : 'rgba(255,255,255,0.10)', active ? '#0f172a' : '#e2e8f0');
    fx += 132;
  }
  const bw = 340;
  ctx.fillStyle = '#fde047';
  ctx.beginPath();
  ctx.roundRect(cx - bw / 2, fy + 58, bw, 46, 10);
  ctx.fill();
  text(ctx, '▶  KICK OFF  (ENTER)', cx, fy + 81, 18, '#0f172a', 'bold', 'center');
  text(ctx, 'Mouse: click a club, then a formation, then KICK OFF.', cx, fy + 122, 11, '#94a3b8', 'bold', 'center');
}

// ---- full-time ---------------------------------------------------------------
export function drawFullTime(ctx, match) {
  const home = match.teams[0];
  const away = match.teams[1];
  ctx.fillStyle = 'rgba(5,8,20,0.68)';
  ctx.fillRect(0, HUD_H, CANVAS_W - PANEL_W, CANVAS_H - HUD_H - FOOTER_H);
  const cx = (CANVAS_W - PANEL_W) / 2;
  const w = 640;
  const x = cx - w / 2;
  let y = 110;
  text(ctx, 'FULL-TIME', cx, y, 40, '#fde047', 'bold', 'center');
  y += 44;
  text(ctx, `${home.club.name}  ${match.score[0]} — ${match.score[1]}  ${away.club.name}`, cx, y, 22, '#ffffff', 'bold', 'center');
  y += 34;
  // Scorers.
  if (match.scorers.length === 0) {
    text(ctx, 'No goals — a goalless derby.', cx, y, 13, '#94a3b8', 'bold', 'center');
  } else {
    for (const s of match.scorers) {
      const club = match.teams[s.team].club;
      text(ctx, `${formatClock((s.half - 1) * 180 + s.clock)}  ${s.player.name} (${club.short})`, cx, y, 13, '#e2e8f0', 'bold', 'center');
      y += 20;
    }
  }
  y += 16;
  // Stats table.
  const s = match.stats;
  const rows = [
    ['SHOTS', s.shots[0], s.shots[1]],
    ['ON TARGET', s.onTarget[0], s.onTarget[1]],
    ['PASSES', s.passes[0], s.passes[1]],
    ['POSSESSION', `${match.possessionPct(0)}%`, `${match.possessionPct(1)}%`],
    ['FOULS', s.fouls[0], s.fouls[1]],
    ['CORNERS', s.corners[0], s.corners[1]],
  ];
  text(ctx, 'MATCH STATS', cx, y, 13, '#fde047', 'bold', 'center');
  y += 22;
  for (const [label, a, b] of rows) {
    text(ctx, label, cx - 130, y, 12, '#94a3b8', 'bold', 'center');
    text(ctx, String(a), cx - 30, y, 13, '#ffffff', 'bold', 'center');
    text(ctx, String(b), cx + 30, y, 13, '#ffffff', 'bold', 'center');
    y += 20;
  }
  y += 12;
  // Man of the match.
  if (match.motm) {
    const m = match.motm;
    const club = match.teams[m.team].club;
    text(ctx, `★ MAN OF THE MATCH — ${m.name} (${club.name}) · ${m.goals} goals, ${m.assists} assists, ${m.tackles} tackles`, cx, y, 14, '#fde047', 'bold', 'center');
    y += 30;
  }
  text(ctx, 'R — REMATCH    ·    M — BACK TO MENU', cx, y, 13, '#e2e8f0', 'bold', 'center');
}
