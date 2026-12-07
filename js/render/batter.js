// Batter animation, driven by motion measured frame by frame from the reference game
// (shot-tracks.js: joint positions only, no artwork). The batter stands side-on facing the off side
// (screen right), seen from behind the stumps, so the front foot is further away (higher on screen).
//
// What the reference does, and so what this does:
// - The hands stay close to the body and travel a short path; most of the bat's movement is the bat
//   turning towards or away from the camera, so it is drawn shorter when it points at or away from us.
//   (Swinging a full-length bat round in the plane of the screen is what looked like a whirlwind.)
// - Before the ball is bowled the batter taps the bat, then lifts it a little.
// - A shot is 12-20 frames: frame `contact` lands exactly SWING_LEAD after the tap, the last frame is
//   held until the result has shown, then the batter eases back to the stance.
// - The bat is hidden behind the body for a few frames of some shots (pull, hook, flick).
import { lerp, clamp } from '../util.js';
import { SWING_LEAD } from '../config.js';
import { solve2, drawFigure, drawBatFrom } from './rig.js';
import { STANCE_FRAME, TAP, SHOT_TRACKS } from './shot-tracks.js';

// Bone lengths (metres): long, lanky limbs; long enough to reach every measured hand and foot.
const UPPER_ARM = 0.43, FOREARM = 0.43, THIGH = 0.58, SHIN = 0.6;
const BAT_LENGTH = 0.77;      // full bat, handle top to toe, at the reference's proportions
const TAP_RATE = 60;          // the reference's frame rate for the pre-delivery tap
const BLEND_IN = 0.05;        // seconds to blend from the pose on screen into a shot's first frame

export const SHOTS = SHOT_TRACKS;

// Which shot a tap plays, from the side tapped and the delivery.
export function shotFor(d, side) {
  if (side === 'off') return { full: 'drive', good: 'drive', short: 'cut', bouncer: 'upper' }[d.len];
  if (d.len === 'full' && d.type === 'spin') return 'sweep';
  return { full: 'flick', good: 'pull', short: 'pull', bouncer: 'hook' }[d.len];
}

const POINTS = ['hip', 'neck', 'head', 'fb', 'ff', 'ht', 'hl', 'h'];
function fromFrame(f) {
  const p = {};
  POINTS.forEach((k, i) => { p[k] = [f[i * 2], f[i * 2 + 1]]; });
  p.bat = f[16]; p.len = f[17]; p.hide = f[18];
  return p;
}
const STANCE = fromFrame(STANCE_FRAME);
const ease = t => t * t * (3 - 2 * t);

// Blend two poses: points in straight lines, the bat angle the short way round.
function mix(a, b, t) {
  const out = {};
  for (const k of POINTS) out[k] = [lerp(a[k][0], b[k][0], t), lerp(a[k][1], b[k][1], t)];
  const d = ((b.bat - a.bat + 540) % 360) - 180;
  out.bat = (a.bat + d * t + 360) % 360;
  out.len = lerp(a.len, b.len, t);
  out.hide = t < 0.5 ? a.hide : b.hide;
  return out;
}

// A pose part-way through a list of frames (f is a fractional frame index, held at the ends).
function sample(frames, f) {
  const i = clamp(Math.floor(f), 0, frames.length - 1), j = Math.min(i + 1, frames.length - 1);
  return mix(fromFrame(frames[i]), fromFrame(frames[j]), clamp(f - i, 0, 1));
}

// Pose at time t, from game state.
export function poseParams(G, t) {
  let p = STANCE;
  const sw = G.sw;
  if (sw) {
    const S = SHOT_TRACKS[sw.shot], u = Math.max(0, t - sw.at);
    p = sample(S.frames, u * S.contact / SWING_LEAD);
    if (sw.from && u < BLEND_IN) p = mix(sw.from, p, ease(u / BLEND_IN));
  } else if (G.mode === 'bat' && G.rel != null && (G.ph === 'runup' || G.ph === 'flight' || G.ph === 'result')) {
    // the tap and lift, timed to finish as the ball is released
    p = sample(TAP, (t - (G.rel - TAP.length / TAP_RATE)) * TAP_RATE);
  }
  if (G.relaxAt != null && t > G.relaxAt) p = mix(p, STANCE, ease(clamp((t - G.relaxAt) / 0.35, 0, 1)));
  return p;
}

// Pose -> rig joints. Knees and elbows come from fixed bone lengths. The top hand belongs to the far
// arm (drawn behind the body), the bottom hand to the near arm (drawn in front), as in the reference.
// The far foot (front foot) is drawn first.
function joints(p) {
  const hip = p.hip, sh = [p.neck[0], p.neck[1] - 0.05];
  const knee = m => m[0];                         // knees bend forward, towards the off side
  const legFar = solve2(hip, p.ff, THIGH, SHIN, knee), legNear = solve2(hip, p.fb, THIGH, SHIN, knee);
  const elbow = m => -m[1];                       // elbows hang below the line from shoulder to hand
  const armFar = solve2(sh, p.ht, UPPER_ARM, FOREARM, elbow), armNear = solve2(sh, p.hl, UPPER_ARM, FOREARM, elbow);
  return {
    fb: legFar.end, kb: legFar.mid, ff: legNear.end, kf: legNear.mid,
    hip, neck: p.neck, head: p.head, sb: sh, sf: sh,
    eb: armFar.mid, hb: armFar.end, ef: armNear.mid, hf: armNear.end,
  };
}

// The pose at time t, as rig joints plus the bat. Returns {J, bat, shot}.
export function batterPose(G, t) {
  const p = poseParams(G, t);
  return { J: joints(p), bat: { top: p.h, angle: p.bat, len: p.len * BAT_LENGTH, hide: !!p.hide }, shot: G.sw && G.sw.shot };
}

// Draw the batter (and bat) with feet at screen point (sx, sy), sc pixels per metre.
export function drawBatterFigure(c, sx, sy, sc, pose, style) {
  const { J, bat } = pose, top = { x: sx + bat.top[0] * sc, y: sy - bat.top[1] * sc };
  if (bat.hide) drawBatFrom(c, top, bat.angle, bat.len, sc);
  drawFigure(c, sx, sy, sc, J, style);
  if (!bat.hide) drawBatFrom(c, top, bat.angle, bat.len, sc);
}
