// Every tuning number and colour for Ember Ridge Grand Prix, in one place.
// The world is a fixed-size top-down circuit; the camera follows the player's car
// and the renderer scales the view to the window, so no rule depends on screen size.

export const STEP = 1 / 60;

export const RACE = {
  laps: 3,
  cars: 4,
  countdownSeconds: 3,
};

/** The circuit's control points, in world pixels. A closed loop, driven clockwise. */
export const TRACK_POINTS = [
  [520, 420],
  [1080, 260],
  [1780, 290],
  [2180, 520],
  [2120, 920],
  [2340, 1220],
  [1900, 1460],
  [1420, 1320],
  [1160, 1520],
  [720, 1460],
  [460, 1160],
  [660, 860],
  [360, 640],
];

export const TRACK = {
  halfWidth: 58,
  samplesPerSegment: 26,
  kerbEvery: 3,
};

/** Where the speed pads sit, as fractions around the lap (0 is the start line). */
export const BOOST_PADS = [0.18, 0.52, 0.84];

export const CAR = {
  length: 46,
  width: 24,
  radius: 17,
  accel: 430,
  brake: 620,
  reverseAccel: 220,
  maxSpeed: 560,
  maxReverse: 140,
  drag: 0.35,
  grip: 7.5,
  driftGrip: 2.6,
  steerRate: 2.5,
  offTrackGrip: 4.0,
  offTrackMax: 250,
  boostSpeed: 760,
  boostSeconds: 1.1,
};

/** The four drivers: the player plus three rivals, each with its own car and pace. */
export const DRIVERS = [
  { name: 'YOU', colour: '#ff5a3c', dark: '#b32a12', number: '7', skill: 1.0, human: true },
  { name: 'MIRA', colour: '#37b6ff', dark: '#0f6fb0', number: '12', skill: 0.97, human: false },
  { name: 'KOBO', colour: '#ffc93c', dark: '#b07f00', number: '23', skill: 0.94, human: false },
  { name: 'SABLE', colour: '#b46bff', dark: '#6d28c9', number: '88', skill: 0.91, human: false },
];

export const PALETTE = {
  grass: '#3d7a37',
  grassDark: '#356b30',
  grassLight: '#478a41',
  sand: '#c9b078',
  asphalt: '#3a3f46',
  asphaltEdge: '#2c3036',
  kerbRed: '#e23b2e',
  kerbWhite: '#f2f0e8',
  startWhite: '#f5f5f0',
  startDark: '#1c1e22',
  boost: '#2ee6d6',
  line: '#f2f0e8',
  panel: 'rgba(12, 16, 22, 0.78)',
  panelEdge: 'rgba(255, 255, 255, 0.14)',
  text: '#f4f6f8',
  muted: '#a9b2bd',
  accent: '#ffb02e',
  danger: '#ff5340',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

export const BEST_KEY = 'ember-ridge.best-lap';
