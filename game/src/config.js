// EMBERFALL — tuning constants: world size, day/night, costs, balance.
// One file, one job: every magic number the rest of the game uses lives here.
export const VIEW = { w: 960, h: 540 };
export const WORLD = { w: 1600, h: 1200 };

export const DAY_LENGTH = 75;   // seconds of daylight
export const NIGHT_LENGTH = 45; // seconds of night
export const CYCLE = DAY_LENGTH + NIGHT_LENGTH;
export const WIN_DAY = 4;       // survive until dawn of day 4 = 3 nights

export const PLAYER = {
  speed: 175, radius: 16, maxHp: 100, maxHunger: 100,
  gatherRange: 78, swingRange: 76, swingArc: 1.15, swingDamage: 25,
  swingCooldown: 0.38, hungerDrain: 0.55, starveDamage: 2.2, regenRate: 0.9,
};

export const WOLF = {
  speed: 132, radius: 15, hp: 50, damage: 8, attackRange: 34,
  attackCooldown: 1.0, fireRepel: 150, nightSpawn: [1, 2, 3],
};

export const COSTS = {
  campfire: { wood: 5, stone: 3 },
  shelter: { wood: 8, stone: 0 },
  fence: { wood: 4, stone: 0 },
};

export const RESOURCES = {
  tree: { hits: 3, yieldWood: 3, color: '#2f6b2f' },
  rock: { hits: 3, yieldStone: 2, color: '#8a8f98' },
  bush: { hits: 1, yieldBerry: 3, regrow: 30, color: '#7a4a8c' },
};

export const BERRY_FOOD = 26;      // hunger restored by one berry
export const CAMPFIRE_LIGHT = 190; // light radius at night
export const CAMPFIRE_HEAL = 1.2;  // hp/s while near a lit campfire

export const COLORS = {
  grassDay: '#4d8a3f', grassNight: '#1c2f22',
  dirt: '#7a5a38', water: '#2f6fb0', waterNight: '#16324e',
  hudBg: 'rgba(8, 16, 10, 0.78)', hudBorder: '#c9a86a',
  gold: '#f2c14e', red: '#e5484d', green: '#58c472',
};

export const CONTROLS_TEXT = [
  'WASD / Arrows — move',
  'E or Click — gather / chop / mine',
  'SPACE — swing axe (fight wolves)',
  '1 Campfire  2 Shelter  3 Fence — build',
  'Q — eat a berry (+hunger)',
  'ENTER — start / restart    M — mute    D — demo',
];
