// The opposition's innings, simulated ball by ball for the overhead view.
import { SIM } from '../config.js';
import { D2R, lerp, pick, rnd } from '../util.js';
import { nearestTo } from './field.js';

export function simWeights(stars) {
  const s = (stars - 1) / 4, out = {};
  for (const k in SIM.weak) out[k] = lerp(SIM.weak[k], SIM.strong[k], s);
  return out;
}

// One ball. Returns what the overhead view animates: kind, angle, distance, catcher or chaser, duration.
export function simBall(F, stars, r = Math.random) {
  const k = pick(simWeights(stars), r);
  if (k === 'wd') return { kind: 'wide', dist: 0, ang: 0, dur: 0.3 };
  if (k === 'W') {
    const how = pick({ c: 0.55, b: 0.3, l: 0.15 }, r);
    if (how === 'c') {
      const i = 1 + Math.floor(r() * (F.length - 1)), f = F[i];
      return { kind: 'out', how: `c ${f.n} b {b}`, ang: f.a, dist: f.d, carry: f.d, loft: true, catcher: i, dur: 0.3 + f.d / 160 };
    }
    return { kind: 'out', how: how === 'b' ? 'b {b}' : 'lbw b {b}', flash: true, ang: 0, dist: 0, dur: 0.5 };
  }
  const runs = +k;
  if (runs === 0) {
    const i = 1 + Math.floor(r() * (F.length - 1)), f = F[i];
    return { kind: 'runs', runs: 0, ang: f.a + rnd(-4, 4, r), dist: Math.min(f.d, 30), catcher: i, dur: 0.4 };
  }
  const ang = rnd(-150, 150, r);
  const dist = runs === 6 ? rnd(76, 86, r) : runs === 4 ? 68 : runs === 3 ? rnd(55, 62, r) : runs === 2 ? rnd(40, 52, r) : rnd(24, 36, r);
  const o = { kind: 'runs', runs, ang, dist, loft: runs === 6, carry: runs === 6 ? dist : 0, dur: 0.3 + dist / 160 };
  if (runs < 4) { const th = ang * D2R; o.chaser = nearestTo(F, Math.sin(th) * dist, Math.cos(th) * dist).i; }
  return o;
}

export const toResult = o => o.kind === 'wide' ? { wide: true } : o.kind === 'out' ? { how: o.how } : { runs: o.runs };
