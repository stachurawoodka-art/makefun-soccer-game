// DERBY DAWN — shared constants: canvas layout, pitch geometry, clubs, formations.
// Everything on screen is drawn from these numbers, so a screenshot always shows the
// same pitch, goals, scoreboard and clock in the same place.

export const CANVAS_W = 1280;
export const CANVAS_H = 800;
export const HUD_H = 64;
export const FOOTER_H = 64;

// Right-hand info panel.
export const PANEL_X = 1016;
export const PANEL_W = 248;

// Pitch rectangle (world coordinates == canvas coordinates here).
export const PITCH = { x: 24, y: 72, w: 972, h: 656 };
export const GOAL_MOUTH = 170; // goal mouth height in px
export const GOAL_DEPTH = 20;
export const CROSSBAR_Z = 34; // ball must be below this to count as a goal

export const PLAYER_R = 13;
export const BALL_R = 7;
export const HALF_SECONDS = 180; // 3-minute halves
export const TICKS_PER_SEC = 60;
export const DT = 1 / TICKS_PER_SEC;

// The 8 clubs of the Derby Dawn league. All names, colours and badges are original.
export const CLUBS = [
  { name: 'Dawn Rovers', short: 'DRV', primary: '#d92638', secondary: '#ffffff', accent: '#ffd23e', town: 'Sunrise Bay' },
  { name: 'Harbor City', short: 'HAR', primary: '#1d4ed8', secondary: '#ffffff', accent: '#7dd3fc', town: 'Portside' },
  { name: 'Ember United', short: 'EMB', primary: '#ea580c', secondary: '#111827', accent: '#fde68a', town: 'Coalford' },
  { name: 'Forest Vale', short: 'FOR', primary: '#15803d', secondary: '#ffffff', accent: '#bef264', town: 'Greenhollow' },
  { name: 'Royal Meridian', short: 'MER', primary: '#7e22ce', secondary: '#fbbf24', accent: '#e9d5ff', town: 'Meridian' },
  { name: 'Coastal Stars', short: 'CST', primary: '#0e7490', secondary: '#ffffff', accent: '#a5f3fc', town: 'Tidepool' },
  { name: 'Ironworks FC', short: 'IRN', primary: '#374151', secondary: '#ef4444', accent: '#d1d5db', town: 'Furnace Town' },
  { name: 'Golden Wheat', short: 'GLD', primary: '#b45309', secondary: '#1e3a8a', accent: '#fde047', town: 'Harvest Plain' },
];

// 6 formations: anchor points for the 4 outfield players, as fractions of the pitch
// (x: 0 = own goal line, 1 = halfway line; y: 0 = top touchline, 1 = bottom).
export const FORMATIONS = [
  { name: '2-2 Diamond', spots: [[0.20, 0.28], [0.20, 0.72], [0.55, 0.28], [0.55, 0.72]] },
  { name: '1-2-1 Arrow', spots: [[0.16, 0.50], [0.42, 0.26], [0.42, 0.74], [0.70, 0.50]] },
  { name: '2-1-1 Spear', spots: [[0.20, 0.28], [0.20, 0.72], [0.45, 0.50], [0.70, 0.50]] },
  { name: '1-1-2 Twin', spots: [[0.18, 0.50], [0.45, 0.50], [0.68, 0.26], [0.68, 0.74]] },
  { name: '3-1 Wall', spots: [[0.18, 0.24], [0.18, 0.50], [0.18, 0.76], [0.55, 0.50]] },
  { name: '1-3 Surge', spots: [[0.16, 0.50], [0.50, 0.22], [0.50, 0.50], [0.50, 0.78]] },
];

export const SKILL_NAMES = ['PAC', 'PAS', 'SHO', 'TAC', 'STA'];

// Fictional player names, drawn by seeded RNG so squads are identical every run.
export const FIRST_NAMES = [
  'Marco', 'Lena', 'Tomas', 'Aiko', 'Felix', 'Nadia', 'Oscar', 'Priya', 'Dario', 'Mina',
  'Kofi', 'Elsa', 'Ravi', 'Sofia', 'Hugo', 'Ines', 'Boris', 'Tara', 'Yusuf', 'Greta',
  'Leo', 'Amara', 'Nils', 'Celia',
];
export const LAST_NAMES = [
  'Vane', 'Kessler', 'Okafor', 'Lindqvist', 'Marsh', 'Tanaka', 'Novak', 'Reyes', 'Haldane', 'Petrov',
  'Sorensen', 'Ibarra', 'Kowalski', 'Nguyen', 'Ferro', 'Ashford', 'Diallo', 'Berg', 'Costa', 'Weber',
  'Larsen', 'Moreau', 'Silva', 'Brandt',
];

export function pitchCenterX() { return PITCH.x + PITCH.w / 2; }
export function pitchCenterY() { return PITCH.y + PITCH.h / 2; }
export function goalMouthTop() { return pitchCenterY() - GOAL_MOUTH / 2; }
export function goalMouthBottom() { return pitchCenterY() + GOAL_MOUTH / 2; }
