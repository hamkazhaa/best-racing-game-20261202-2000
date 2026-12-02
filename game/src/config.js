// COPPERSPINE GP — every tuning number and colour in one place.
// The world is a desert canyon ~3600 x 2400 units; the camera follows the
// player car, so no rule below depends on the browser window size.
export const STEP = 1 / 60;

export const WORLD = { width: 4000, height: 2700 };

/** Track ribbon width (drivable asphalt) and the dusty shoulder beside it. */
export const TRACK = { width: 176, shoulder: 46, samples: 720 };

export const RACE = {
  laps: 3,
  cars: 6,
  /** Boost pads on the circuit and slick patches (oil / loose dirt). */
  boosts: 4,
  slicks: 3,
  /** Dust storm cycle: calm seconds, then storm seconds, ramping over 2 s. */
  stormCalm: 26,
  stormLength: 9,
  stormRamp: 2,
  /** km/h shown when the car runs at top speed on a straight. */
  kmhAtTopSpeed: 262,
  topSpeed: 620,
  /** Seconds a car needs to be towed back to the line after leaving the world. */
  rescueAfter: 6,
};

/** Player car tuning (AI cars scale from these by personality). */
export const CAR = {
  length: 46,
  width: 24,
  accel: 560,
  brake: 900,
  reverseAccel: 320,
  reverseTop: 200,
  grip: 3.4,
  offTrackGrip: 1.5,
  offTrackDrag: 0.55,
  slickGrip: 0.45,
  boostTop: 890,
  boostAccel: 900,
  boostTime: 1.25,
  wallBounce: 0.35,
};

/** The twelve named corners of Copperspine Circuit, in lap order. */
export const CORNERS = [
  'Copper Gate',
  'Anvil Hairpin',
  'Rattler Esses',
  'Coyote Kink',
  'Mesquite Bowl',
  'Redwall Dive',
  'Dust Devil',
  'Canyon Thread',
  "Buzzard's Perch",
  'Ironwood Sweep',
  'Sunstrike Bend',
  'Foundry Turn',
];

export const PALETTE = {
  duskSky: '#2b1d4e',
  duskHorizon: '#e2703a',
  canyonFloor: '#8a5a34',
  canyonRock: '#6e4526',
  canyonSand: '#c98d54',
  asphalt: '#3a3a40',
  asphaltEdge: '#e8e4da',
  asphaltCentre: '#f5c542',
  racingLine: '#7fe3ff',
  boostPad: '#37e6a0',
  slickOil: '#17141f',
  player: '#f4f1ea',
  playerStripe: '#ff7a2f',
  hudPanel: 'rgba(16, 10, 26, 0.72)',
  hudText: '#f4f1ea',
  hudMuted: '#c9b8a6',
  hudAccent: '#ff9a3d',
  dust: '#d9a05f',
  panel: '#171226',
  text: '#f4f1ea',
  muted: '#b9a894',
  gold: '#f5c542',
};

/** Broadcast font stack; the game ships no font files. */
export const FONT = '"Arial Narrow", "Helvetica Neue", Arial, sans-serif';
export const FONT_BOLD = 'bold "Arial Narrow", "Helvetica Neue", Arial, sans-serif';

export const BEST_KEY = 'copperspine-gp.best';
export const RESULTS_KEY = 'copperspine-gp.results';
