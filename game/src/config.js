// Lantern Hollow — every tuning number and colour in one place.
// The world is a fixed 2400x1600 hollow; the renderer shows a 1280x720 window of it
// through a camera that follows the lantern-keeper, so no rule below depends on the screen.

export const WORLD = { width: 2400, height: 1600 };
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** One full day cycle: daylight, then night. */
export const DAY_LENGTH = 100;
export const NIGHT_LENGTH = 50;
export const CYCLE = DAY_LENGTH + NIGHT_LENGTH;
/** Survive this many nights and dawn brings the victory screen. */
export const NIGHTS_TO_WIN = 3;

export const PLAYER = {
  speed: 205,
  sprintSpeed: 300,
  radius: 16,
  maxHealth: 100,
  maxHunger: 100,
  /** Hunger drains to empty over this many seconds. */
  hungerSeconds: 300,
  /** Health regained per second while well fed and unhurt. */
  regenPerSecond: 1.5,
  /** Seconds after damage before health starts coming back. */
  regenDelay: 6,
  maxStamina: 100,
  staminaDrain: 28,
  staminaRegen: 18,
  /** Lantern light radius with no torch; a lit torch reaches further. */
  lanternRadius: 95,
  torchRadius: 185,
  /** How long a crafted torch burns, in seconds. */
  torchSeconds: 90,
  swingSeconds: 0.38,
  swingRange: 96,
  swingArc: 1.9,
  gatherRange: 78,
  interactRange: 70,
  buildRange: 420,
};

export const TREE = { hp: 3, wood: 2, radius: 26 };
export const ROCK = { hp: 3, stone: 2, radius: 24 };
export const BUSH = { berries: 3, regrowSeconds: 60, radius: 22 };
export const FLAX = { fiber: 2, radius: 16 };

export const FIRE = {
  lightRadius: 290,
  lightRadiusRain: 205,
  /** Fuel drains this fast while lit; one wood fed in adds FUEL_PER_WOOD. */
  fuelDrain: 2,
  fuelDrainRain: 3,
  fuelPerWood: 40,
  maxFuel: 100,
  cookSeconds: 3,
  /** Wisps burn this fast inside the firelight. */
  wispBurnPerSecond: 12,
};

export const SNARE = { radius: 60, catchSeconds: 20 };
export const FENCE = { length: 132, wood: 4 };

export const WISP = {
  speed: 72,
  speedNightDeep: 92,
  radius: 14,
  touchDamage: 12,
  /** One torch swing ends a wisp. */
  hp: 1,
  spawnInterval: 12,
  /** Wisps never come closer to a lit fire than this. */
  fireKeepOut: 210,
};

export const STALKER = {
  speed: 96,
  radius: 30,
  hp: 3,
  touchDamage: 25,
  fireKeepOut: 200,
  score: 50,
};

export const RABBIT = { speed: 120, fleeRadius: 130, radius: 10 };

export const SCORE = { day: 100, gather: 5, build: 20, banish: 15, cook: 10 };

/** How many of each thing the hollow holds at the start of a game. */
export const COUNTS = { trees: 46, rocks: 18, bushes: 14, flax: 12, rabbits: 6, ponds: 3 };

export const PALETTE = {
  skyDay: '#9fc3e8',
  skyDusk: '#e8976a',
  skyNight: '#0b1026',
  groundDay: '#5d7a44',
  groundNight: '#1d2b1a',
  pond: '#3f7f9e',
  pondNight: '#16283a',
  tree: '#2c5233',
  treeDark: '#1d3a24',
  treeAutumn: '#b06a2c',
  trunk: '#5a3d26',
  rock: '#8d8d94',
  rockDark: '#5f5f66',
  berry: '#c73e5e',
  flax: '#c9b458',
  player: '#e8b64c',
  cloak: '#7a4a2b',
  fire: '#ff9a2e',
  ember: '#ff5a1f',
  wisp: '#b678ff',
  stalker: '#1a1026',
  rabbit: '#8a6f4d',
  fence: '#7a5a34',
  hudPanel: 'rgba(20, 16, 10, 0.72)',
  hudText: '#f2e6c9',
  hudMuted: '#c9b98f',
  heart: '#e5484d',
  hunger: '#f2a93b',
  stamina: '#7fc76a',
};

export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'lantern-hollow.best';
