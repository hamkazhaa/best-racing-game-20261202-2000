// The people of Copperspine GP: five named rivals, each with a driving style
// the AI actually uses, a livery colour and a silhouette the player can read
// at a glance. The player is car 0, "YOU".
//
// Style numbers are multipliers on the base car: top speed, corner nerve
// (how late they brake), line discipline (how close they hold the racing
// line), aggression (how hard they fight for a gap) and dust nerve (how
// much a storm rattles them). Numbers here are the game, not decoration.
export const RIVALS = [
  {
    name: 'VEXA KORRA',
    short: 'VEXA',
    style: 'Late braker — dives for the inside',
    color: '#e5484d',
    dark: '#8f1d20',
    topSpeed: 1.04,
    brakeLate: 0.72,
    discipline: 0.86,
    aggression: 0.95,
    dustNerve: 0.9,
    shape: 'wedge',
  },
  {
    name: 'DUNE MARLOWE',
    short: 'DUNE',
    style: 'Metronome — never rattled, never rushed',
    color: '#2fb3a3',
    dark: '#14594f',
    topSpeed: 0.99,
    brakeLate: 0.95,
    discipline: 0.99,
    aggression: 0.45,
    dustNerve: 1.0,
    shape: 'tourer',
  },
  {
    name: 'SABLE OKONKWO',
    short: 'SABLE',
    style: 'Blocker — owns the inside line',
    color: '#e8a33d',
    dark: '#8a5c14',
    topSpeed: 1.0,
    brakeLate: 0.9,
    discipline: 0.94,
    aggression: 0.8,
    dustNerve: 0.92,
    shape: 'boxy',
  },
  {
    name: 'RUE CALLAN',
    short: 'RUE',
    style: 'Weaver — slips through gaps that are not there',
    color: '#8b7cf6',
    dark: '#453a8f',
    topSpeed: 1.02,
    brakeLate: 0.82,
    discipline: 0.72,
    aggression: 0.88,
    dustNerve: 0.85,
    shape: 'dart',
  },
  {
    name: 'TAMSIN WREN',
    short: 'TAMSIN',
    style: 'Rookie charger — fast, wild in the dust',
    color: '#9dc44a',
    dark: '#54691f',
    topSpeed: 1.06,
    brakeLate: 0.66,
    discipline: 0.68,
    aggression: 0.98,
    dustNerve: 0.55,
    shape: 'wedge',
  },
];

export const PLAYER = {
  name: 'YOU',
  short: 'YOU',
  style: 'Copper car — your grand prix to lose',
  color: '#f4f1ea',
  dark: '#8a8378',
  topSpeed: 1.0,
  brakeLate: 1.0,
  discipline: 1.0,
  aggression: 1.0,
  dustNerve: 1.0,
  shape: 'tourer',
};

/** One line per named corner, shown on the menu track map. */
export const CORNER_NOTES = {
  'Copper Gate': 'Flat out past the gantry — the whole canyon watches.',
  'Anvil Hairpin': 'Hardest brake on the lap. Late here costs two places.',
  'Rattler Esses': 'Left-right-left over the ridge. Keep it tidy.',
  'Coyote Kink': 'A lift, not a brake — if you trust the car.',
  'Mesquite Bowl': 'Long, sandy bowl. The line is wide, the grip is not.',
  'Redwall Dive': 'Downhill into the red rock. Brake in a straight line.',
  'Dust Devil': 'The wind lives here. Storms bite hardest at this turn.',
  'Canyon Thread': 'The narrowest cut on the lap — one car wide, no mercy.',
  'Buzzard\'s Perch': 'Blind crest. Commit before you can see the exit.',
  'Ironwood Sweep': 'A long right that rewards patience and a late apex.',
  'Sunstrike Bend': 'Into the low sun. The racing line glows for a reason.',
  'Foundry Turn': 'Last corner. Nail it and the straight is yours.',
};

/** Broadcast ticker lines, cycled on the results screen and the menu. */
export const TICKER = [
  'COPPERSPINE GP — 3 LAPS OF THE DESERT CANYON AT DUSK',
  'DUST STORMS ROLL IN EVERY HALF MINUTE — THE GLOWING LINE IS THE FAST LINE',
  '4 BOOST PADS, 3 SLICK PATCHES, 12 NAMED CORNERS, 6 CARS',
  'VEXA KORRA BRAKES LATER THAN ANYONE — DO NOT FOLLOW HER INTO ANVIL',
  'TAMSIN WREN IS THE FASTEST CAR IN THE DUST AND THE WILDEST',
  'THE GANTRY AT COPPER GATE DECIDES EVERY LAP — HIT THE LINE CLEAN',
];

/** Result-screen headlines by finishing position. */
export function headlineFor(position) {
  if (position === 1) return 'CANYON CHAMPION';
  if (position === 2) return 'SO CLOSE — P2 AT THE GATE';
  if (position === 3) return 'PODIUM IN THE DUST';
  if (position === 4) return 'JUST OFF THE PODIUM';
  if (position === 5) return 'MIDFIELD — THE CANYON BITES BACK';
  return 'LAST — THE DUST ATE YOUR RACE';
}
