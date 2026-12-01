// NEON SWARM — tuning: every number the game plays by, in one place.
// A neon wave shooter on a 1280x800 field. The Vanguard (player ship)
// holds the bottom of the screen and shoots upward; enemies pour in from
// the top in waves. Survive on three hulls, chain kills into a combo
// multiplier, and grab the perks that drop from broken enemies.

export const FIELD_W = 1280;
export const FIELD_H = 800;

// The player's ship.
export const SHIP = {
  radius: 16,
  speed: 520, // pixels per second
  fireGap: 0.18, // seconds between shots
  swiftGap: 0.09, // fire gap while the swift-fire perk runs
  bulletSpeed: 820,
  bulletRadius: 5,
  hulls: 3,
  graceAfterHit: 1.5, // seconds of invulnerability after losing a hull
  startX: FIELD_W / 2,
  startY: FIELD_H - 90,
};

// Enemy kinds. Each kind is a shape, a colour, a behaviour and a price.
//   spark  — small amber triangle, drifts down on a sine weave.
//   needle — slim cyan dart, fast, zigzags hard across the field.
//   coil   — violet ring that spirals in toward the player's column.
//   anvil  — big red hexagon, slow, tough, and splits into two sparks.
export const FOES = {
  spark: { hp: 1, points: 40, speed: 75, radius: 14, colour: '#ffb02e' },
  needle: { hp: 1, points: 90, speed: 185, radius: 12, colour: '#37e6ff' },
  coil: { hp: 2, points: 150, speed: 110, radius: 18, colour: '#c26bff' },
  anvil: { hp: 6, points: 280, speed: 45, radius: 30, colour: '#ff4d6d' },
};

// Which kinds a wave may contain. Later waves unlock the nastier kinds.
export const WAVE_ROSTER = [
  ['spark'],
  ['spark', 'needle'],
  ['spark', 'needle', 'coil'],
  ['spark', 'needle', 'coil', 'anvil'],
];

// How many enemies a wave fields, and how fast they arrive.
export const waveBudget = (wave) => 8 + wave * 5;
export const spawnGap = (wave) => Math.max(0.25, 0.65 - wave * 0.05);

// Perks that can drop from a destroyed enemy.
export const PERKS = {
  triple: { key: 'T', label: 'TRIPLE SHOT', seconds: 10, colour: '#37e6ff' },
  swift: { key: 'F', label: 'SWIFT FIRE', seconds: 8, colour: '#ffb02e' },
  aegis: { key: 'A', label: 'AEGIS SHIELD', seconds: 0, colour: '#7dff8a' },
};
export const DROP_CHANCE = 0.1;
export const PERK_FALL_SPEED = 130;
export const PERK_RADIUS = 15;

// Combo: kills inside the window extend the chain; every fourth chained
// kill raises the multiplier by one, up to x4. Clearing a wave pays a bonus.
export const COMBO_WINDOW = 3.0;
export const COMBO_STEP = 4;
export const COMBO_MAX = 4;
export const waveClearBonus = (wave) => 200 + 50 * wave;

// Between waves the banner shows, then the next wave spawns.
export const BETWEEN_WAVES = 2.4;

// Colours for the backdrop and the interface.
export const INK = {
  spaceTop: '#070312',
  spaceBottom: '#12082e',
  hud: '#eaf6ff',
  dim: '#8fa8c8',
  banner: '#ffe9a8',
  danger: '#ff4d6d',
};
