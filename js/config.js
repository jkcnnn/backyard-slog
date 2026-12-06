// Game-feel numbers live here, and only here.
// When tuning (timing, ball speed, catch odds), change this file and note the change in the cycle brief.

// Pitch geometry in metres. z runs from the batter's popping crease (0) towards the bowler.
export const PITCH = {
  releaseZ: 19.3,   // where the ball leaves the bowler's hand
  releaseY: 2.2,    // release height
  hitZ: 0.5,        // contact point in front of the popping crease
  stumpsZ: -1.22,   // batter's stumps
  farStumpsZ: 20.12,
  boundary: 65,
};

// Low camera behind the batter's stumps. Depth beyond the crease is stretched so the far end
// sits near the horizon like the reference footage.
export const CAMERA = {
  depthStretch: 3.5, // multiplies z for z > 0
  distance: 7,       // camera distance behind the popping crease
  focal: 1.03,       // focal length as a fraction of stage width
  horizon: 0.43,     // horizon height as a fraction of stage height
  crease: 0.86,      // popping crease height on screen as a fraction of stage height
};

// The swing animation reaches the ball this long after the tap, so players tap slightly early.
export const SWING_LEAD = 0.14;

// Timing windows in seconds either side of perfect, for a 1-star bowling side.
// Each extra star narrows every window by perStar (5%).
export const TIMING = { perfect: 0.04, good: 0.08, fair: 0.12, poor: 0.16, perStar: 0.05 };

// Bowler types. T = seconds from release to the contact point, ru = run-up seconds,
// z0 = where the run-up starts, kmh = displayed speed range.
export const BOWLER_TYPES = {
  pace:   { T: [0.78, 0.86], ru: 1.1,  z0: 34, kmh: [136, 149] },
  medium: { T: [0.90, 0.98], ru: 0.95, z0: 30, kmh: [114, 127] },
  spin:   { T: [1.05, 1.15], ru: 0.6,  z0: 25, kmh: [80, 92] },
};
export const SPEED_PER_STAR = 0.03;      // each star takes 3% off the flight time
export const SLOWER_BALL = { minStars: 3, chance: 0.1, timeFactor: 1.22, kmhFactor: 0.85 };

// Lengths: bz = bounce point, r and g shape the rise after the bounce.
export const LENGTHS = {
  full:    { bz: 2.2, r: 0.2,  g: 0.012 },
  good:    { bz: 5,   r: 0.18, g: 0.011 },
  short:   { bz: 9,   r: 0.2,  g: 0.008 },
  bouncer: { bz: 12,  r: 0.24, g: 0.007 },
};
// Line = sideways position at the batter (metres, off side positive).
export const LINES = { pads: -0.28, stumps: -0.02, off: 0.24, wide: 0.44 };
export const LINE_WEIGHTS = { pads: 0.24, stumps: 0.28, off: 0.32, wide: 0.12 };

// Outcome tables from the original game's data: right side vs wrong side, by timing tier
// (0 perfect, 1 good, 2 fair, 3 poor). 'C' = caught. Random picks are resolved in engine/delivery.js.
export const WRONG_SIDE_OUT_CHANCE = 0.7;
export const LBW_CHANCE = 0.45;

// Opposition innings simulation: per-ball outcome weights for a 1-star (weak) and 5-star (strong) side.
export const SIM = {
  weak:   { 0: 0.38, 1: 0.25, 2: 0.12, 3: 0.02, 4: 0.12, 6: 0.05, W: 0.06, wd: 0.02 },
  strong: { 0: 0.18, 1: 0.12, 2: 0.12, 3: 0.02, 4: 0.22, 6: 0.28, W: 0.05, wd: 0.02 },
};

export const MATCH_DEFAULTS = { overs: 10, wickets: 10 };
export const OVER_CHOICES = [2, 5, 10];
export const WICKET_CHOICES = [3, 5, 10];
