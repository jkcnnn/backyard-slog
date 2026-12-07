// Deliveries, ball flight, and how a shot is judged. No drawing, no timers.
import { PITCH, CAMERA, BOWLER_TYPES, LENGTHS, LINES, LINE_WEIGHTS, TIMING, SPEED_PER_STAR, SLOWER_BALL, WRONG_SIDE_OUT_CHANCE, LBW_CHANCE } from '../config.js';
import { clamp, lerp, pick, rnd } from '../util.js';
import { nearestToAngle } from './field.js';

const { releaseZ: RZ, releaseY: RY, hitZ: ZH, stumpsZ } = PITCH;

export function newDelivery(type, stars, r = Math.random) {
  const len = type === 'spin'
    ? pick({ full: 0.45, good: 0.42, short: 0.13 }, r)
    : pick({ full: 0.34, good: 0.3, short: 0.24, bouncer: 0.06 + stars * 0.02 }, r);
  const line = pick(LINE_WEIGHTS, r);
  const B = BOWLER_TYPES[type];
  let T = rnd(...B.T, r) * (1 - SPEED_PER_STAR * (stars - 1)), slow = false;
  if (type === 'pace' && stars >= SLOWER_BALL.minStars && r() < SLOWER_BALL.chance) { T *= SLOWER_BALL.timeFactor; slow = true; }
  const turn = type === 'spin' ? rnd(0.1, 0.26, r) * (r() < 0.5 ? -1 : 1) : 0;
  const d = {
    type, len, line, T, slow, turn,
    lx: LINES[line] + rnd(-0.04, 0.04, r), rx: 0.3,
    kmh: Math.round(rnd(...B.kmh, r) * (slow ? SLOWER_BALL.kmhFactor : 1)),
    ...LENGTHS[len],
  };
  d.best = ballAtZ(d, ZH).x < 0.1 ? 'leg' : 'off';   // the side the shot should be played to
  d.thit = T * (RZ - ZH) / RZ;                        // seconds from release to the contact point
  return d;
}

// Ball position (metres) when it is at depth z.
export function ballAtZ(d, z) {
  const k = (RZ - z) / RZ;
  let x = lerp(d.rx, d.lx, k);
  if (z < d.bz) x += d.turn * (d.bz - z) / Math.max(d.bz, 1);
  let y;
  if (z >= d.bz) { const u = (z - d.bz) / (RZ - d.bz); y = RY * u + 0.3 * u * (1 - u); }
  else { const q = d.bz - z; y = Math.max(0.04, d.r * q - d.g * q * q); }
  return { x, y, z };
}
// Where the ball is t seconds after release. The camera stretches depth (see CAMERA), so a ball moving
// at constant speed in metres would crawl near the bowler and rush the last few metres on screen.
// Instead its depth is chosen so it moves at an even pace on screen, as in the reference footage,
// still reaching the contact point exactly at d.thit.
const inv = z => 1 / ((z > 0 ? z * CAMERA.depthStretch : z) + CAMERA.distance);
const fromInv = w => { const zv = 1 / w - CAMERA.distance; return zv > 0 ? zv / CAMERA.depthStretch : zv; };
export function zAt(d, t) {
  const w0 = inv(RZ), w1 = inv(ZH), tau = t / d.thit;
  // Past the bat it speeds up smoothly (no jump in speed) and reaches the stumps about 0.2 x thit later.
  const w = tau <= 1 ? w0 + (w1 - w0) * tau : w1 + (w1 - w0) * (tau - 1) + 1.0 * (tau - 1) ** 2;
  return fromInv(w);
}
export const ballAt = (d, t) => ballAtZ(d, zAt(d, t));

export function timingWindows(stars) {
  const f = 1 - TIMING.perStar * (stars - 1);
  return { p: TIMING.perfect * f, g: TIMING.good * f, f: TIMING.fair * f, q: TIMING.poor * f };
}

// dt = seconds the swing arrived after (positive) or before (negative) the ball.
// Returns {tier, label} plus one of: miss:true | force:'lbw b {b}'|'b {b}' | outcome: 6|4|3|2|0|'C'.
export function judge(d, side, dt, win, r = Math.random) {
  const a = Math.abs(dt);
  const tier = a <= win.p ? 0 : a <= win.g ? 1 : a <= win.f ? 2 : a <= win.q ? 3 : 4;
  const label = tier === 0 ? 'Perfect' : dt < 0 ? (tier >= 3 ? 'Far too early' : 'Early') : (tier >= 3 ? 'Far too late' : 'Late');
  if (tier === 4) return { tier, label, miss: true };
  const right = side === d.best;
  const atStumps = ballAtZ(d, stumpsZ), onStumps = Math.abs(atStumps.x) < 0.15 && atStumps.y < 0.74;
  if (!right && onStumps && (d.len === 'full' || d.len === 'good') && r() < WRONG_SIDE_OUT_CHANCE) {
    return { tier, label, miss: true, force: side === 'off' ? 'lbw b {b}' : 'b {b}' };
  }
  const outcome = right
    ? [6, 4, r() < 0.7 ? 2 : 3, r() < 0.6 ? 'C' : 2][tier]
    : [r() < 0.5 ? 4 : 2, 2, r() < 0.5 ? 'C' : 0, 'C'][tier];
  return { tier, label, outcome };
}

// Where the hit ball goes. e = timing error scaled -1..1 (early sends it more to leg).
export function shotPath(F, d, side, outcome, e, r = Math.random) {
  const L = side === 'leg';
  const base = L ? { full: d.type === 'spin' ? -88 : -38, good: -60, short: -85, bouncer: -108 }[d.len]
                 : { full: 20, good: 40, short: 80, bouncer: 105 }[d.len];
  const ang = base + clamp(e, -1, 1) * 22 + rnd(-5, 5, r);
  if (outcome === 'C') {
    const b = nearestToAngle(F, ang), f = F[b.i];
    return { kind: 'out', how: `c ${f.n} b {b}`, ang: f.a, dist: Math.max(24, f.d - rnd(0, 6, r)), loft: true, catcher: b.i, dur: 1.1 };
  }
  if (outcome === 0) {
    const b = nearestToAngle(F, ang), f = F[b.i];
    return { kind: 'runs', runs: 0, ang: f.a, dist: Math.min(f.d, 28), loft: false, catcher: b.i, dur: 0.9 };
  }
  const dist = outcome === 6 ? rnd(80, 95, r) : outcome === 4 ? 72 : outcome === 3 ? rnd(55, 61, r) : rnd(42, 50, r);
  return { kind: 'runs', runs: outcome, ang, dist, loft: outcome === 6, dur: outcome === 6 ? 1.1 : 1 };
}

// The ball went past the bat (no shot, or a miss). Returns {res, bowled}.
export function passResult(d, swung, force, r = Math.random) {
  const atStumps = ballAtZ(d, stumpsZ), atCrease = ballAtZ(d, 0);
  if (force) return { res: { how: force }, bowled: force[0] === 'b' };
  if (Math.abs(atStumps.x) < 0.15 && atStumps.y < 0.74) return { res: { how: 'b {b}' }, bowled: true };
  if (atCrease.x < -0.12 && atCrease.x > -0.45 && atCrease.y < 0.65 && (d.len === 'full' || d.len === 'good') && r() < LBW_CHANCE) return { res: { how: 'lbw b {b}' }, bowled: false };
  if (d.line === 'wide' && !swung && r() < 0.5) return { res: { wide: true }, bowled: false };
  return { res: { runs: 0 }, bowled: false };
}
