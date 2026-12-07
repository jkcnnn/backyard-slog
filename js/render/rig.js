// The shared character rig. Every player (batter, bowler, fielder, umpire) is the same skeleton:
// named joints in metres, measured from the point between the feet, y up.
//   fb/ff = back/front foot, kb/kf = knees, hip, neck (top of the spine, at the shoulders), head,
//   eb/hb = back elbow/hand, ef/hf = front elbow/hand.
// Side-on figures (the batter) have x pointing the way they face; front-on figures (bowler, fielders,
// umpire) have x pointing to screen right.
// A pose is a map of joint -> [x, y]. Animation = keyframed poses blended with lerpPose / samplePoses.
// Appearance is a separate style object, so kits and custom captains change the look, not the animation.
//
// Art direction (from the reference): tall and lanky, thin tapered limbs, narrow torso, small head,
// caricature face with a big nose, flat colour with thin dark outlines.
import { project, line } from './view.js';
import { lerp } from '../util.js';

export const JOINTS = ['fb', 'kb', 'ff', 'kf', 'hip', 'neck', 'head', 'eb', 'hb', 'ef', 'hf'];

// Front-on standing pose.
export const STAND = { fb: [-.1, 0], kb: [-.09, .55], ff: [.1, 0], kf: [.09, .55], hip: [0, 1.0], neck: [0, 1.58], head: [0, 1.77], eb: [-.17, 1.28], hb: [-.15, 1.0], ef: [.17, 1.28], hf: [.15, 1.0] };
// Fielder walking in / ready: knees bent, hands forward.
export const READY = { fb: [-.16, 0], kb: [-.14, .5], ff: [.16, 0], kf: [.14, .5], hip: [0, .92], neck: [0, 1.48], head: [0, 1.67], eb: [-.2, 1.15], hb: [-.12, .9], ef: [.2, 1.15], hf: [.12, .9] };
// Arms up: a catch taken.
export const CATCH = { fb: [-.12, 0], kb: [-.1, .55], ff: [.12, 0], kf: [.1, .55], hip: [0, 1.0], neck: [0, 1.58], head: [0, 1.77], eb: [-.24, 1.78], hb: [-.22, 2.08], ef: [.24, 1.78], hf: [.22, 2.08] };

export function runnerPose(ph) {
  const b = Math.abs(Math.sin(ph)) * 0.06, s = Math.sin(ph);
  return {
    fb: [-.1, .07 * Math.max(0, s)], kb: [-.11, .55 + .16 * Math.max(0, s) + b],
    ff: [.1, .07 * Math.max(0, -s)], kf: [.11, .55 + .16 * Math.max(0, -s) + b],
    hip: [0, 1.0 + b], neck: [0, 1.58 + b], head: [0, 1.77 + b],
    eb: [-.22, 1.32 + b], hb: [-.2, 1.08 + .17 * s + b], ef: [.22, 1.32 + b], hf: [.2, 1.08 - .17 * s + b],
  };
}

export function lerpPose(a, b, t) {
  const out = {};
  for (const k of JOINTS) out[k] = [lerp(a[k][0], b[k][0], t), lerp(a[k][1], b[k][1], t)];
  return out;
}

// keys: [{t: seconds, pose}] in time order. Returns the blended pose at time t.
export function samplePoses(keys, t) {
  if (t <= keys[0].t) return keys[0].pose;
  for (let i = 1; i < keys.length; i++) {
    if (t <= keys[i].t) return lerpPose(keys[i - 1].pose, keys[i].pose, (t - keys[i - 1].t) / (keys[i].t - keys[i - 1].t));
  }
  return keys[keys.length - 1].pose;
}

const OL = '#151a28';
let olw = 2;

// A tapered limb with rounded ends and a dark outline: drawn as an outline pass, then a fill pass.
function capsule(c, a, b, w1, w2, fill) {
  const dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  // Filled as three separate shapes so overlapping windings never cut holes.
  const shape = (e) => {
    c.beginPath();
    c.moveTo(a.x + nx * (w1 + e), a.y + ny * (w1 + e)); c.lineTo(b.x + nx * (w2 + e), b.y + ny * (w2 + e));
    c.lineTo(b.x - nx * (w2 + e), b.y - ny * (w2 + e)); c.lineTo(a.x - nx * (w1 + e), a.y - ny * (w1 + e)); c.closePath(); c.fill();
    c.beginPath(); c.arc(a.x, a.y, w1 + e, 0, 7); c.fill();
    c.beginPath(); c.arc(b.x, b.y, w2 + e, 0, 7); c.fill();
  };
  c.fillStyle = OL; shape(olw);
  c.fillStyle = fill; shape(0);
}
function blob(c, x, y, rx, ry, fill, rot = 0) {
  c.fillStyle = OL; c.beginPath(); c.ellipse(x, y, rx + olw, ry + olw, rot, 0, 7); c.fill();
  c.fillStyle = fill; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, 7); c.fill();
}
export function darker(hex, k = 0.2) {
  if (!hex || hex[0] !== '#') return hex;
  const n = parseInt(hex.slice(1), 16), f = v => Math.round(v * (1 - k));
  return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`;
}

// Style: {body, legs, acc?, sleeve?, pads?, gloves?, cap?, helmet?, hair?, skin?, nose?, front?, face?}
//   front: true for figures facing the camera; face: 1 or -1, the way a side-on figure faces.
export function drawFigure(c, sx, sy, sc, J, o) {
  const q = k => ({ x: sx + J[k][0] * sc, y: sy - J[k][1] * sc }), w = m => Math.max(0.6, m * sc);
  olw = Math.max(0.8, Math.min(2.4, 0.022 * sc));
  c.lineJoin = 'round'; c.lineCap = 'round';
  const skin = o.skin || '#e0ae84', sleeve = o.sleeve || o.body, legD = darker(o.legs, 0.22), bodD = darker(o.body, 0.22);
  const dir = o.face || 1;

  // ground shadow
  c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.ellipse(sx + 0.05 * sc, sy, 0.4 * sc, 0.06 * sc, 0, 0, 7); c.fill();

  const leg = (k, f, dark) => {
    const hp = q('hip'), kn = q(k), ft = q(f);
    capsule(c, hp, kn, w(0.085), w(0.062), dark ? legD : o.legs);
    if (o.pads) {
      capsule(c, kn, { x: ft.x, y: ft.y - 0.07 * sc }, w(0.085), w(0.07), dark ? '#dedbd2' : '#faf8f1');
      c.strokeStyle = 'rgba(0,0,0,.16)'; c.lineWidth = Math.max(0.8, 0.012 * sc);
      for (const f2 of [0.3, 0.6]) { const p = { x: kn.x + (ft.x - kn.x) * f2, y: kn.y + (ft.y - kn.y) * f2 }; c.beginPath(); c.moveTo(p.x - 0.07 * sc, p.y); c.lineTo(p.x + 0.07 * sc, p.y); c.stroke(); }
    } else capsule(c, kn, ft, w(0.058), w(0.045), dark ? legD : o.legs);
    const sx2 = o.front ? 0 : dir * 0.06 * sc;
    blob(c, ft.x + sx2, ft.y - 0.03 * sc, w(o.front ? 0.07 : 0.12), w(0.045), dark ? '#e4e2da' : '#ffffff');
  };
  // Arms hang from two shoulders, not from the neck: set by the pose (sb/sf) or derived here.
  const S = shoulders(J, o.front);
  const arm = (e, h, dark) => {
    const sh = { x: sx + S[e === 'eb' ? 'sb' : 'sf'][0] * sc, y: sy - S[e === 'eb' ? 'sb' : 'sf'][1] * sc }, el = q(e), hd = q(h);
    capsule(c, sh, el, w(0.05), w(0.044), dark ? darker(sleeve, 0.18) : sleeve);
    capsule(c, el, hd, w(0.04), w(0.034), dark ? darker(skin, 0.12) : skin);
    if (o.gloves) blob(c, hd.x, hd.y, w(0.058), w(0.058), dark ? '#e4e2da' : '#ffffff');
    else blob(c, hd.x, hd.y, w(0.038), w(0.038), skin);
  };

  leg('kb', 'fb', !o.front);
  arm('eb', 'hb', !o.front);
  // torso: narrow, a little wider at the shoulders
  const hp = q('hip'), nk = q('neck');
  capsule(c, hp, nk, w(0.105), w(0.125), o.body);
  if (o.acc) { // contrasting shoulder patch
    c.fillStyle = o.acc; c.beginPath(); c.ellipse(nk.x, nk.y + 0.06 * sc, w(0.1), w(0.06), 0, 0, 7); c.fill();
  }
  c.fillStyle = 'rgba(255,255,255,.16)'; c.beginPath(); c.ellipse(lerp(hp.x, nk.x, 0.55) - 0.03 * sc * dir, lerp(hp.y, nk.y, 0.55), w(0.03), w(0.17), Math.atan2(nk.x - hp.x, hp.y - nk.y), 0, 7); c.fill();
  leg('kf', 'ff', false);
  drawHead(c, q('head'), sc, o, dir);
  arm('ef', 'hf', false);
}

function drawHead(c, h, sc, o, dir) {
  const r = 0.115 * sc, skin = o.skin || '#e8b48c', skinD = darker(skin, 0.12), detail = sc > 30;
  const P = (x, y) => ({ x: h.x + dir * x * sc, y: h.y + y * sc });   // head-local, x towards the face
  // neck
  c.fillStyle = skinD; c.fillRect(h.x - 0.035 * sc, h.y + r * 0.6, 0.07 * sc, 0.09 * sc);
  if (o.front) {
    blob(c, h.x, h.y, r, r * 1.08, skin);
    if (detail) {
      c.fillStyle = OL; [-1, 1].forEach(s => { c.beginPath(); c.arc(h.x + s * 0.04 * sc, h.y, Math.max(0.8, 0.013 * sc), 0, 7); c.fill(); });
      blob(c, h.x, h.y + 0.035 * sc, 0.026 * sc, 0.032 * sc, skin);
    }
  } else {
    // Profile: oval head, small ear, big caricature nose, eye under the peak, a little mouth.
    blob(c, h.x - dir * 0.01 * sc, h.y + 0.005 * sc, r * 0.95, r * 1.1, skin);
    if (detail && !o.helmet) { const ear = P(-0.03, 0.02); blob(c, ear.x, ear.y, 0.022 * sc, 0.03 * sc, skinD); }
    if (o.hair && !o.helmet) { const hp = P(-0.08, 0.04); c.fillStyle = o.hair; c.beginPath(); c.ellipse(hp.x, hp.y, 0.03 * sc, 0.05 * sc, 0, 0, 7); c.fill(); }
  }
  const capC = o.helmet || o.cap;
  if (!capC) { if (!o.front) profileFeatures(c, P, sc, skin, detail); return; }
  // Cap or helmet: a dome over the top and back of the head, a peak over the eyes.
  const cx = h.x - (o.front ? 0 : dir * 0.015 * sc), cy = h.y - 0.025 * sc, rr = r * 1.1;
  const back = o.helmet && !o.front ? 0.35 : 0;   // a helmet comes further down the back of the head
  c.fillStyle = OL; c.beginPath(); c.arc(cx, cy, rr + olw, Math.PI - (dir > 0 ? back : 0), 2 * Math.PI + (dir < 0 ? back : 0)); c.closePath(); c.fill();
  c.fillStyle = capC; c.beginPath(); c.arc(cx, cy, rr, Math.PI - (dir > 0 ? back : 0), 2 * Math.PI + (dir < 0 ? back : 0)); c.closePath(); c.fill();
  const pk = o.front ? { x: cx, y: cy } : P(0.1, -0.025);
  c.fillStyle = OL; c.beginPath(); c.ellipse(pk.x, pk.y + 0.004 * sc, (o.front ? rr * 0.9 : rr * 0.62) + olw, rr * 0.15 + olw, 0, 0, 7); c.fill();
  c.fillStyle = darker(capC, 0.22); c.beginPath(); c.ellipse(pk.x, pk.y + 0.004 * sc, o.front ? rr * 0.9 : rr * 0.62, rr * 0.15, 0, 0, 7); c.fill();
  c.fillStyle = 'rgba(255,255,255,.3)'; c.beginPath(); c.ellipse(cx - 0.025 * sc * dir, cy - rr * 0.55, rr * 0.35, rr * 0.15, -0.3 * dir, 0, 7); c.fill();
  if (o.helmet && !o.front && detail) {
    // grille: two bars from the peak down past the nose to the chin
    c.strokeStyle = 'rgba(213,217,223,.85)'; c.lineWidth = Math.max(1, 0.012 * sc);
    for (const off of [0, 0.045]) {
      const g0 = P(0.15 - off * 0.3, -0.01), g1 = P(0.17 - off, 0.06), g2 = P(0.1 - off, 0.12);
      c.beginPath(); c.moveTo(g0.x, g0.y); c.quadraticCurveTo(g1.x, g1.y, g2.x, g2.y); c.stroke();
    }
  }
  if (!o.front) profileFeatures(c, P, sc, skin, detail);
}

// Big caricature nose, eye under the peak, a little mouth. Drawn last so the face reads at a glance.
function profileFeatures(c, P, sc, skin, detail) {
  if (!detail) { const n = P(0.11, 0.035); blob(c, n.x, n.y, 0.045 * sc, 0.03 * sc, skin); return; }
  const a = P(0.07, -0.01), tip = P(0.18, 0.05), b2 = P(0.08, 0.065);
  c.beginPath(); c.moveTo(a.x, a.y);
  c.quadraticCurveTo(P(0.16, -0.005).x, P(0.16, -0.005).y, tip.x, tip.y);
  c.quadraticCurveTo(P(0.14, 0.085).x, P(0.14, 0.085).y, b2.x, b2.y); c.closePath();
  c.fillStyle = skin; c.fill(); c.strokeStyle = OL; c.lineWidth = olw; c.stroke();
  const e = P(0.05, -0.012);
  c.fillStyle = '#ffffff'; c.beginPath(); c.ellipse(e.x, e.y, 0.021 * sc, 0.024 * sc, 0, 0, 7); c.fill();
  c.strokeStyle = OL; c.lineWidth = Math.max(0.6, olw * 0.5); c.stroke();
  c.fillStyle = OL; const pp = P(0.058, -0.01); c.beginPath(); c.arc(pp.x, pp.y, Math.max(0.8, 0.011 * sc), 0, 7); c.fill();
  const m1 = P(0.045, 0.09), m2 = P(0.085, 0.085);
  c.strokeStyle = OL; c.lineWidth = Math.max(0.8, olw * 0.7); c.beginPath(); c.moveTo(m1.x, m1.y); c.lineTo(m2.x, m2.y); c.stroke();
}
const w2 = (sc, m) => Math.max(0.6, m * sc);

// Shoulder points for a pose: front-on figures have them either side of the neck, side-on figures
// slightly in front of and behind it (the batter's pose sets them itself).
export function shoulders(J, front) {
  if (J.sb && J.sf) return { sb: J.sb, sf: J.sf };
  const n = J.neck;
  return front ? { sb: [n[0] - 0.13, n[1] - 0.05], sf: [n[0] + 0.13, n[1] - 0.05] }
               : { sb: [n[0] - 0.03, n[1] - 0.05], sf: [n[0] + 0.04, n[1] - 0.05] };
}

// Two-bone inverse kinematics: given a root (shoulder or hip), a target (hand or foot) and the two
// bone lengths, return the middle joint (elbow or knee) and the reachable end point. `bend` picks
// which of the two possible solutions: a function scoring a candidate middle joint, highest wins.
export function solve2(root, target, l1, l2, bend) {
  const dx = target[0] - root[0], dy = target[1] - root[1];
  let d = Math.hypot(dx, dy) || 1e-6;
  const ux = dx / d, uy = dy / d;
  const reach = l1 + l2 - 1e-4;
  const end = d > reach ? [root[0] + ux * reach, root[1] + uy * reach] : target;
  d = Math.min(d, reach);
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const bx = root[0] + ux * a, by = root[1] + uy * a;
  const m1 = [bx - uy * h, by + ux * h], m2 = [bx + uy * h, by - ux * h];
  return { mid: bend(m1) >= bend(m2) ? m1 : m2, end };
}

// Draw a figure standing at world position (px, 0, pz).
export function drawFigureAt(c, px, pz, J, o) {
  const g = project(px, 0, pz);
  drawFigure(c, g.x, g.y, g.s, J, o);
}

// The bat: dark-red grip, pale blade with a red label, drawn from the hands along angle (0 = down,
// 90 = forward, 180 = up), in the figure's facing direction.
// The batter's bat, drawn from the top of the handle. len is the length seen on screen in metres
// (shorter when the bat points towards or away from the camera); the handle is the top 27%.
export function drawBatFrom(c, top, angleDeg, len, sc) {
  const a = angleDeg * Math.PI / 180, ux = Math.sin(a), uy = Math.cos(a);   // screen: y down
  const at = f => ({ x: top.x + ux * f * len * sc, y: top.y + uy * f * len * sc });
  const g1 = at(0.27), tip = at(1), wide = Math.max(4, 0.1 * sc), thin = Math.max(2, 0.045 * sc);
  c.lineCap = 'round';
  c.strokeStyle = OL; c.lineWidth = thin + olw; c.beginPath(); line(c, top, g1); c.stroke();
  c.strokeStyle = '#b02a24'; c.lineWidth = thin; c.beginPath(); line(c, top, g1); c.stroke();
  if (len * sc < 2) return;
  c.lineCap = 'butt';
  c.strokeStyle = OL; c.lineWidth = wide + olw * 2; c.beginPath(); line(c, g1, tip); c.stroke();
  c.strokeStyle = '#f0d9a6'; c.lineWidth = wide; c.beginPath(); line(c, g1, tip); c.stroke();
  c.strokeStyle = '#d8342b'; c.beginPath(); line(c, at(0.34), at(0.52)); c.stroke();
  c.lineCap = 'round';
}

export function drawBat(c, hands, angleDeg, sc, dir = 1) {
  const a = angleDeg * Math.PI / 180, ux = Math.sin(a) * dir, uy = Math.cos(a);   // screen: y down
  const at = d => ({ x: hands.x + ux * d * sc, y: hands.y + uy * d * sc });
  const g0 = at(-0.06), g1 = at(0.2), tip = at(0.95);
  c.lineCap = 'round';
  c.strokeStyle = OL; c.lineWidth = Math.max(2, 0.05 * sc) + olw; c.beginPath(); line(c, g0, g1); c.stroke();
  c.strokeStyle = '#b02a24'; c.lineWidth = Math.max(2, 0.05 * sc); c.beginPath(); line(c, g0, g1); c.stroke();
  c.lineCap = 'butt';
  c.strokeStyle = OL; c.lineWidth = Math.max(4, 0.12 * sc) + olw * 2; c.beginPath(); line(c, g1, tip); c.stroke();
  c.strokeStyle = '#f0d9a6'; c.lineWidth = Math.max(4, 0.12 * sc); c.beginPath(); line(c, g1, tip); c.stroke();
  c.strokeStyle = '#d8342b'; c.beginPath(); line(c, at(0.27), at(0.45)); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,.35)'; c.lineWidth = Math.max(1, 0.025 * sc); c.beginPath(); line(c, at(0.5), at(0.9)); c.stroke();
  c.lineCap = 'round';
}
