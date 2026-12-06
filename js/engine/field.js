// Fielding positions. Angles in degrees: 0 = straight down the ground, positive = off side.
import { D2R, rnd } from '../util.js';

export const RING = [[12, 27, 'mid-off'], [-12, 27, 'mid-on'], [45, 30, 'cover'], [85, 28, 'point'], [125, 30, 'gully'], [-55, 30, 'midwicket'], [-95, 28, 'square leg'], [-140, 56, 'fine leg'], [150, 57, 'third man']];
export const DEEP = [[20, 61, 'long-off'], [-20, 61, 'long-on'], [-60, 61, 'deep midwicket'], [55, 61, 'deep cover'], [95, 59, 'deep point'], [-100, 59, 'deep square leg']];

// A field with `deepCount` boundary riders replacing the nearest ring fielders. Index 0 is the keeper.
export function makeField(deepCount, r = Math.random) {
  const F = RING.map(([a, d, n]) => ({ a, d, n }));
  [...DEEP].sort(() => r() - 0.5).slice(0, Math.min(5, deepCount)).forEach(([a, d, n]) => {
    let bi = -1, bd = 1e9;
    F.forEach((f, i) => { if (f.d > 50) return; const dd = Math.abs(f.a - a); if (dd < bd) { bd = dd; bi = i; } });
    if (bi >= 0) F[bi] = { a, d, n };
  });
  F.forEach(f => { f.a += rnd(-6, 6, r); });
  return [{ a: 180, d: 5, n: 'the keeper', k: true }, ...F];
}

export const fielderXY = f => ({ x: Math.sin(f.a * D2R) * f.d, y: Math.cos(f.a * D2R) * f.d });

export function nearestTo(F, x, y) {
  let best = null;
  F.forEach((f, i) => { if (f.k) return; const p = fielderXY(f), d = Math.hypot(p.x - x, p.y - y); if (!best || d < best.d) best = { i, d }; });
  return best;
}

export function nearestToAngle(F, a) {
  let best = null;
  F.forEach((f, i) => { if (f.k) return; const d = Math.abs(((f.a - a + 540) % 360) - 180); if (!best || d < best.d) best = { i, d }; });
  return best;
}
