// Batter animation. The batter stands side-on facing the off side (screen right).
// Each pose is a handful of parameters (feet, hips, lean, hands, bat angle) that become rig joints;
// shots are keyframes of those parameters, so new shots are just new numbers.
// Bat angle: 0 = pointing down, 90 = forward (off side), 180 = up, 270 = back (leg side).
//
// Timeline of a shot (seconds after the tap), matched to the reference footage:
//   0 -> 0.07 backlift, 0.07 -> 0.14 down-swing to contact (SWING_LEAD), 0.14 -> 0.28 follow-through,
//   then the follow-through is held until the result has shown, then the batter relaxes back to stance.
import { lerp, clamp, D2R } from '../util.js';
import { solve2 } from './rig.js';

// Bone lengths (metres): long, lanky limbs like the reference.
const UPPER_ARM = 0.31, FOREARM = 0.29, THIGH = 0.5, SHIN = 0.52, GRIP_GAP = 0.12;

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
  // Hands sweep in an arc around the shoulders rather than cutting straight across.
  const px = lerp(a.hx + a.lean, b.hx + b.lean, t), py = lerp(a.hy, b.hy, t) + 0.5;
  const pa = Math.atan2(a.hands[1] - (a.hy + 0.5), a.hands[0] - (a.hx + a.lean)), pb = Math.atan2(b.hands[1] - (b.hy + 0.5), b.hands[0] - (b.hx + b.lean));
  let da = pb - pa; if (da > Math.PI) da -= 2 * Math.PI; if (da < -Math.PI) da += 2 * Math.PI;
  const ra = Math.hypot(a.hands[0] - (a.hx + a.lean), a.hands[1] - (a.hy + 0.5)), rb = Math.hypot(b.hands[0] - (b.hx + b.lean), b.hands[1] - (b.hy + 0.5));
  const ang = pa + da * t, rad = lerp(ra, rb, t);
  out.hands = [px + Math.cos(ang) * rad, py + Math.sin(ang) * rad];
  for (const k of ['kb', 'kf']) if (a[k] || b[k]) { const A = a[k] || null, B = b[k] || null; out[k] = A && B ? [lerp(A[0], B[0], t), lerp(A[1], B[1], t)] : (t < 0.5 ? A : B); }
  return out;
}

// Parameters -> rig joints. Elbows and knees are solved from fixed bone lengths so limbs never
// stretch: knees bend forward; the front (top-hand) elbow points down and forward, the back
// (bottom-hand) elbow down and back. The top hand holds the top of the handle; the bottom hand sits
// GRIP_GAP further down the bat, so the bat always looks gripped.
function joints(p) {
  const hip = [p.hx, p.hy];
  const kneeFwd = m => m[0] * 1 - Math.abs(m[1] - hip[1] / 2) * 0.1;
  const legB = solve2(hip, [p.fbx, 0], THIGH, SHIN, kneeFwd), legF = solve2(hip, [p.ffx, 0], THIGH, SHIN, kneeFwd);
  const kb = p.kb || legB.mid, kf = p.kf || legF.mid;
  const fb = p.kb ? [p.fbx, 0] : legB.end, ff = p.kf ? [p.ffx, 0] : legF.end;
  const neck = [hip[0] + p.lean, hip[1] + 0.57], head = [neck[0] + 0.07 + p.lean * 0.2, neck[1] + 0.19];
  const sf = [neck[0] + 0.04, neck[1] - 0.05], sb = [neck[0] - 0.03, neck[1] - 0.05];
  const a = p.bat * D2R, dir = [Math.sin(a), -Math.cos(a)];
  const top = p.hands;
  const armF = solve2(sf, top, UPPER_ARM, FOREARM, m => -m[1] + 0.6 * m[0]);
  // If the hands are out of reach, the bat follows the top hand that was actually reached.
  const hf = armF.end, hb = [hf[0] + dir[0] * GRIP_GAP, hf[1] + dir[1] * GRIP_GAP];
  const armB2 = solve2(sb, hb, UPPER_ARM, FOREARM, m => -m[1] - 0.6 * m[0]);
  return { fb, kb, ff, kf, hip, neck, head, sb, sf, eb: armB2.mid, hb: armB2.end, ef: armF.mid, hf };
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
