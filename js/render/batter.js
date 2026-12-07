// Batter animation. The batter stands side-on facing the off side (screen right).
// Each pose is a handful of parameters (feet, hips, lean, hands, bat angle) that become rig joints;
// shots are keyframes of those parameters, so new shots are just new numbers.
// Bat angle: 0 = pointing down, 90 = forward (off side), 180 = up, 270 = back (leg side).
//
// Timeline of a shot (seconds after the tap), matched to the reference footage:
//   0 -> 0.07 backlift, 0.07 -> 0.14 down-swing to contact (SWING_LEAD), 0.14 -> 0.28 follow-through,
//   then the follow-through is held until the result has shown, then the batter relaxes back to stance.
import { lerp, clamp } from '../util.js';

const STANCE = { fbx: -0.14, ffx: 0.26, hx: 0.04, hy: 0.98, lean: 0.15, hands: [0.3, 0.92], bat: 8 };
const PRELIFT = { ...STANCE, hands: [0.24, 1.06], bat: -40 };
const BACKLIFT = { fbx: -0.14, ffx: 0.3, hx: 0.02, hy: 0.97, lean: 0.12, hands: [0.05, 1.42], bat: -150 };
const LEAVE = { fbx: -0.14, ffx: 0.32, hx: 0.04, hy: 0.98, lean: 0.1, hands: [0.05, 1.75], bat: 182 };

export const SHOTS = {
  drive: { contact: { fbx: -0.12, ffx: 0.5, hx: 0.14, hy: 0.9, lean: 0.2, hands: [0.42, 0.78], bat: 0 },
           follow: { fbx: -0.06, ffx: 0.52, hx: 0.18, hy: 0.93, lean: 0.14, hands: [0.2, 1.72], bat: 195 } },
  cut:   { contact: { fbx: -0.05, ffx: 0.3, hx: 0.06, hy: 0.95, lean: 0.14, hands: [0.45, 1.25], bat: 85 },
           follow: { fbx: -0.05, ffx: 0.3, hx: 0.05, hy: 0.96, lean: 0.1, hands: [0.1, 1.35], bat: 250 } },
  upper: { contact: { fbx: -0.1, ffx: 0.28, hx: 0.04, hy: 0.98, lean: 0.08, hands: [0.38, 1.6], bat: 125 },
           follow: { fbx: -0.1, ffx: 0.28, hx: 0.02, hy: 0.99, lean: 0.04, hands: [0.1, 1.85], bat: 200 } },
  flick: { contact: { fbx: -0.12, ffx: 0.42, hx: 0.1, hy: 0.92, lean: 0.16, hands: [0.38, 0.85], bat: 15 },
           follow: { fbx: -0.1, ffx: 0.38, hx: 0.06, hy: 0.94, lean: 0.08, hands: [-0.05, 1.2], bat: -70 } },
  pull:  { contact: { fbx: -0.2, ffx: 0.25, hx: 0, hy: 0.96, lean: 0.1, hands: [0.28, 1.3], bat: 85 },
           follow: { fbx: -0.2, ffx: 0.22, hx: -0.03, hy: 0.97, lean: 0.05, hands: [-0.05, 1.62], bat: 235 } },
  hook:  { contact: { fbx: -0.2, ffx: 0.2, hx: -0.02, hy: 0.98, lean: 0.06, hands: [0.22, 1.62], bat: 110 },
           follow: { fbx: -0.22, ffx: 0.18, hx: -0.05, hy: 0.99, lean: 0.02, hands: [-0.1, 1.85], bat: 230 } },
  sweep: { contact: { fbx: -0.25, ffx: 0.5, kb: [-0.05, 0.08], kf: [0.38, 0.45], hx: 0.05, hy: 0.5, lean: 0.32, hands: [0.4, 0.55], bat: 75 },
           follow: { fbx: -0.25, ffx: 0.5, kb: [-0.05, 0.08], kf: [0.38, 0.45], hx: 0.05, hy: 0.5, lean: 0.25, hands: [0.02, 0.75], bat: -60 } },
};

// Which shot a tap plays, from the side tapped and the delivery.
export function shotFor(d, side) {
  if (side === 'off') return { full: 'drive', good: 'drive', short: 'cut', bouncer: 'upper' }[d.len];
  if (d.len === 'full' && d.type === 'spin') return 'sweep';
  return { full: 'flick', good: 'pull', short: 'pull', bouncer: 'hook' }[d.len];
}

const ease = t => t * t * (3 - 2 * t);
function mix(a, b, t) {
  const out = {};
  for (const k of ['fbx', 'ffx', 'hx', 'hy', 'lean', 'bat']) out[k] = lerp(a[k], b[k], t);
  out.hands = [lerp(a.hands[0], b.hands[0], t), lerp(a.hands[1], b.hands[1], t)];
  for (const k of ['kb', 'kf']) if (a[k] || b[k]) { const A = a[k] || null, B = b[k] || null; out[k] = A && B ? [lerp(A[0], B[0], t), lerp(A[1], B[1], t)] : (t < 0.5 ? A : B); }
  return out;
}

// Parameters -> rig joints.
function joints(p) {
  const fb = [p.fbx, 0], ff = [p.ffx, 0], hip = [p.hx, p.hy];
  const kb = p.kb || [(hip[0] + fb[0]) / 2 + 0.07, (hip[1] + fb[1]) / 2];
  const kf = p.kf || [(hip[0] + ff[0]) / 2 + 0.09, (hip[1] + ff[1]) / 2];
  const neck = [hip[0] + p.lean, hip[1] + 0.57], head = [neck[0] + 0.07 + p.lean * 0.2, neck[1] + 0.19];
  const h = p.hands, mid = [(neck[0] + h[0]) / 2, (neck[1] - 0.08 + h[1]) / 2];
  return { fb, kb, ff, kf, hip, neck, head, eb: [mid[0] - 0.07, mid[1] - 0.04], hb: h, ef: [mid[0] + 0.06, mid[1] - 0.07], hf: h };
}

// The pose at time t, from game state. Returns {J, bat, shot}.
export function batterPose(G, t) {
  let p = STANCE;
  const sw = G.sw;
  if (sw) {
    const S = SHOTS[sw.shot], u = t - sw.at;
    p = u < 0.07 ? mix(STANCE, BACKLIFT, ease(clamp(u / 0.07, 0, 1)))
      : u < 0.14 ? mix(BACKLIFT, S.contact, ease((u - 0.07) / 0.07))
      : mix(S.contact, S.follow, ease(clamp((u - 0.14) / 0.14, 0, 1)));
  } else if (G.mode === 'bat' && G.d && (G.ph === 'flight' || G.ph === 'result')) {
    const tb = t - G.rel;
    p = mix(STANCE, PRELIFT, ease(clamp(tb / 0.35, 0, 1)));
    if (G.d.line === 'off' || G.d.line === 'wide') {   // leaving it: bat lifted high out of the way
      const k = clamp((tb - (G.thit - 0.3)) / 0.18, 0, 1);
      if (k > 0) p = mix(p, LEAVE, ease(k));
    }
  }
  if (G.relaxAt != null && t > G.relaxAt) p = mix(p, STANCE, ease(clamp((t - G.relaxAt) / 0.35, 0, 1)));
  return { J: joints(p), bat: p.bat, shot: sw && sw.shot };
}
