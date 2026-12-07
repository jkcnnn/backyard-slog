// Batter animation. The batter stands side-on facing the off side (screen right).
// Each pose is a handful of parameters (feet, hips, lean, hands, bat angle) that become rig joints;
// shots are keyframes of those parameters, so new shots are just new numbers.
// Bat angle: 0 = pointing down, 90 = forward (off side), 180 = up, 270 = back (leg side).
//
// Timeline of a shot (seconds after the tap), matched frame by frame to the reference footage:
//   0 -> 0.06 a short wind-up (the bat stays low: no big backlift), 0.06 -> 0.14 into contact
//   (SWING_LEAD), 0.14 -> 0.30 follow-through, held until the result has shown, then back to stance.
// Each shot turns the bat through roughly half a circle, never a full one. A swing always starts
// from the pose on screen at the moment of the tap, so nothing jumps.
import { lerp, clamp, D2R } from '../util.js';
import { solve2 } from './rig.js';

// Bone lengths (metres): long, lanky limbs like the reference.
const UPPER_ARM = 0.31, FOREARM = 0.29, THIGH = 0.5, SHIN = 0.52, GRIP_GAP = 0.12;

export const STANCE = { fbx: -0.14, ffx: 0.26, hx: 0.04, hy: 0.98, lean: 0.15, hands: [0.3, 0.92], bat: 8 };

// load = the wind-up pose, contact = bat meeting the ball, follow = the held finish.
export const SHOTS = {
  drive: { load: { fbx: -0.14, ffx: 0.34, hx: 0.06, hy: 0.96, lean: 0.14, hands: [0.18, 1.12], bat: -35 },
           contact: { fbx: -0.12, ffx: 0.5, hx: 0.14, hy: 0.9, lean: 0.2, hands: [0.42, 0.8], bat: 5 },
           follow: { fbx: -0.06, ffx: 0.52, hx: 0.18, hy: 0.93, lean: 0.14, hands: [0.28, 1.7], bat: 165 } },
  cut:   { load: { fbx: -0.12, ffx: 0.28, hx: 0.04, hy: 0.97, lean: 0.12, hands: [0.2, 1.3], bat: 20 },
           contact: { fbx: -0.05, ffx: 0.3, hx: 0.06, hy: 0.95, lean: 0.14, hands: [0.45, 1.22], bat: 88 },
           follow: { fbx: -0.05, ffx: 0.3, hx: 0.05, hy: 0.96, lean: 0.1, hands: [0.32, 1.5], bat: 150 } },
  upper: { load: { fbx: -0.12, ffx: 0.28, hx: 0.04, hy: 0.98, lean: 0.1, hands: [0.22, 1.35], bat: 40 },
           contact: { fbx: -0.1, ffx: 0.28, hx: 0.04, hy: 0.98, lean: 0.08, hands: [0.36, 1.58], bat: 115 },
           follow: { fbx: -0.1, ffx: 0.28, hx: 0.02, hy: 0.99, lean: 0.04, hands: [0.2, 1.85], bat: 175 } },
  flick: { load: { fbx: -0.14, ffx: 0.34, hx: 0.06, hy: 0.96, lean: 0.14, hands: [0.24, 1.0], bat: 30 },
           contact: { fbx: -0.12, ffx: 0.42, hx: 0.1, hy: 0.92, lean: 0.16, hands: [0.38, 0.88], bat: 15 },
           follow: { fbx: -0.1, ffx: 0.38, hx: 0.06, hy: 0.94, lean: 0.08, hands: [0.12, 1.15], bat: -60 } },
  pull:  { load: { fbx: -0.18, ffx: 0.25, hx: 0.01, hy: 0.97, lean: 0.12, hands: [0.3, 1.12], bat: 60 },
           contact: { fbx: -0.2, ffx: 0.25, hx: 0, hy: 0.96, lean: 0.1, hands: [0.32, 1.3], bat: 88 },
           follow: { fbx: -0.2, ffx: 0.22, hx: -0.03, hy: 0.97, lean: 0.05, hands: [0.02, 1.62], bat: 238 } },
  hook:  { load: { fbx: -0.18, ffx: 0.22, hx: 0, hy: 0.98, lean: 0.08, hands: [0.28, 1.35], bat: 70 },
           contact: { fbx: -0.2, ffx: 0.2, hx: -0.02, hy: 0.98, lean: 0.06, hands: [0.26, 1.6], bat: 110 },
           follow: { fbx: -0.22, ffx: 0.18, hx: -0.05, hy: 0.99, lean: 0.02, hands: [-0.05, 1.85], bat: 230 } },
  sweep: { load: { fbx: -0.22, ffx: 0.45, kb: [-0.05, 0.2], kf: [0.36, 0.5], hx: 0.05, hy: 0.62, lean: 0.28, hands: [0.3, 0.75], bat: 40 },
           contact: { fbx: -0.25, ffx: 0.5, kb: [-0.05, 0.08], kf: [0.38, 0.45], hx: 0.05, hy: 0.5, lean: 0.32, hands: [0.4, 0.55], bat: 78 },
           follow: { fbx: -0.25, ffx: 0.5, kb: [-0.05, 0.08], kf: [0.38, 0.45], hx: 0.05, hy: 0.5, lean: 0.25, hands: [0.1, 0.8], bat: -30 } },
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

// Pose parameters at time t, from game state.
export function poseParams(G, t) {
  let p = STANCE;
  const sw = G.sw;
  if (sw) {
    const S = SHOTS[sw.shot], u = t - sw.at, from = sw.from || STANCE;
    p = u < 0.06 ? mix(from, S.load, ease(clamp(u / 0.06, 0, 1)))
      : u < 0.14 ? mix(S.load, S.contact, ease((u - 0.06) / 0.08))
      : mix(S.contact, S.follow, ease(clamp((u - 0.14) / 0.16, 0, 1)));
  }
  if (G.relaxAt != null && t > G.relaxAt) p = mix(p, STANCE, ease(clamp((t - G.relaxAt) / 0.35, 0, 1)));
  return p;
}

// The pose at time t, as rig joints. Returns {J, bat, shot}.
export function batterPose(G, t) {
  const p = poseParams(G, t);
  return { J: joints(p), bat: p.bat, shot: G.sw && G.sw.shot };
}
