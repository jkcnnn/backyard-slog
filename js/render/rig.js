// The shared character rig. Every player (batter, bowler, fielder, umpire) is the same skeleton:
// named joints in metres, x to the player's front, y up, measured from the point between the feet.
//   fb/ff = back/front foot, kb/kf = knees, hip, neck, head, eb/hb = back elbow/hand, ef/hf = front elbow/hand.
// A pose is a map of joint -> [x, y]. Animation = keyframed poses blended with lerpPose / samplePoses.
// Appearance (kit colours, pads, helmet, skin) is a separate style object, so kits and custom
// captains can change the look without touching animation.
import { project, line, lerpP, shade } from './view.js';
import { lerp } from '../util.js';

export const JOINTS = ['fb', 'kb', 'ff', 'kf', 'hip', 'neck', 'head', 'eb', 'hb', 'ef', 'hf'];

export const STAND = { fb: [-.1, 0], kb: [-.08, .5], ff: [.1, 0], kf: [.08, .5], hip: [0, .95], neck: [0, 1.5], head: [0, 1.68], eb: [-.2, 1.2], hb: [-.15, 1], ef: [.2, 1.2], hf: [.15, 1] };

export function runnerPose(ph) {
  const b = Math.abs(Math.sin(ph)) * 0.05, s = Math.sin(ph);
  return {
    fb: [-.1, .05 * Math.max(0, s)], kb: [-.1, .5 + .14 * Math.max(0, s) + b],
    ff: [.1, .05 * Math.max(0, -s)], kf: [.1, .5 + .14 * Math.max(0, -s) + b],
    hip: [0, .95 + b], neck: [0, 1.5 + b], head: [0, 1.68 + b],
    eb: [-.24, 1.25 + b], hb: [-.2, 1.05 + .15 * s + b], ef: [.24, 1.25 + b], hf: [.2, 1.05 - .15 * s + b],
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

// Style: {body, legs, acc?, pads?, gloves?, cap?, grille?, skin?, face?}
export function drawFigure(c, sx, sy, sc, J, o) {
  const q = k => ({ x: sx + J[k][0] * sc, y: sy - J[k][1] * sc });
  const w = m => Math.max(1, m * sc), OL = '#141a2b', olw = Math.max(1, Math.min(3, 0.03 * sc));
  const seg = (a, b, width, col) => {
    c.lineCap = 'round';
    c.strokeStyle = OL; c.lineWidth = width + olw; c.beginPath(); line(c, a, b); c.stroke();
    c.strokeStyle = col; c.lineWidth = width; c.beginPath(); line(c, a, b); c.stroke();
  };
  c.lineJoin = 'round';
  const legC = o.legs, legD = shade(o.legs[0] === '#' ? o.legs : '#888888', -0.18), bodD = shade(o.body, -0.2);
  c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.ellipse(sx + 0.05 * sc, sy, 0.42 * sc, 0.065 * sc, 0, 0, 7); c.fill();

  const leg = (h, k, f, dark) => {
    seg(q(h), q(k), w(0.16), dark ? legD : legC);
    if (o.pads) {
      const a = lerpP(q(k), q(f), -0.08), b = lerpP(q(k), q(f), 0.88);
      seg(a, b, w(0.17), dark ? '#dcdad2' : '#f7f5ee');
      c.strokeStyle = 'rgba(0,0,0,.18)'; c.lineWidth = Math.max(1, 0.012 * sc); c.beginPath(); line(c, lerpP(a, b, 0.05), lerpP(a, b, 0.95)); c.stroke();
    } else seg(q(k), q(f), w(0.14), dark ? legD : legC);
    const p = q(f);
    c.fillStyle = OL; c.beginPath(); c.ellipse(p.x + 0.06 * sc, p.y - 0.02 * sc, 0.13 * sc + olw / 2, 0.06 * sc + olw / 2, 0, 0, 7); c.fill();
    c.fillStyle = dark ? '#e2e0d8' : '#fbfaf5'; c.beginPath(); c.ellipse(p.x + 0.06 * sc, p.y - 0.02 * sc, 0.13 * sc, 0.06 * sc, 0, 0, 7); c.fill();
  };
  const arm = (e, h, dark) => {
    seg(q('neck'), q(e), w(0.1), dark ? bodD : o.body);
    seg(q(e), q(h), w(0.085), dark ? bodD : o.body);
    const p = q(h), rr = (o.gloves ? 0.075 : 0.055) * sc;
    c.fillStyle = OL; c.beginPath(); c.arc(p.x, p.y, rr + olw / 2, 0, 7); c.fill();
    c.fillStyle = o.gloves ? '#f7f5ee' : (o.skin || '#d9a679'); c.beginPath(); c.arc(p.x, p.y, rr, 0, 7); c.fill();
  };

  leg('hip', 'kb', 'fb', true);
  arm('eb', 'hb', true);
  const hp = q('hip'), nk = q('neck');
  seg(hp, nk, w(0.27), o.body);
  c.strokeStyle = 'rgba(255,255,255,.18)'; c.lineWidth = w(0.07); c.beginPath(); line(c, lerpP(hp, nk, 0.15), lerpP(nk, hp, 0.1)); c.stroke();
  if (o.acc) { c.strokeStyle = o.acc; c.lineWidth = w(0.08); c.beginPath(); line(c, lerpP(hp, nk, 0.35), lerpP(hp, nk, 0.92)); c.stroke(); }
  leg('hip', 'kf', 'ff', false);

  const h = q('head'), hr = 0.13 * sc;
  c.fillStyle = OL; c.beginPath(); c.arc(h.x, h.y, hr + olw / 2, 0, 7); c.fill();
  c.fillStyle = o.skin || '#d9a679'; c.beginPath(); c.arc(h.x, h.y, hr, 0, 7); c.fill();
  if (o.cap) {
    const dir = o.face || 1;
    c.fillStyle = OL; c.beginPath(); c.arc(h.x, h.y - 0.01 * sc, hr * 1.12 + olw / 2, Math.PI * 0.92, Math.PI * 2.08); c.fill();
    c.fillStyle = o.cap; c.beginPath(); c.arc(h.x, h.y - 0.01 * sc, hr * 1.12, Math.PI * 0.92, Math.PI * 2.08); c.fill();
    c.beginPath(); c.ellipse(h.x + dir * 0.13 * sc, h.y - 0.02 * sc, 0.1 * sc, 0.03 * sc, 0, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,255,255,.25)'; c.beginPath(); c.ellipse(h.x - 0.03 * sc, h.y - 0.08 * sc, 0.05 * sc, 0.025 * sc, -0.3, 0, 7); c.fill();
  }
  if (o.grille) {
    c.strokeStyle = '#c9ced6'; c.lineWidth = Math.max(1, 0.018 * sc);
    for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(h.x + 0.02 * sc, h.y + 0.01 * sc, (0.1 + i * 0.025) * sc, -0.5, 0.8); c.stroke(); }
  }
  arm('ef', 'hf', false);
}

// Draw a figure standing at world position (px, 0, pz).
export function drawFigureAt(c, px, pz, J, o) {
  const g = project(px, 0, pz);
  drawFigure(c, g.x, g.y, g.s, J, o);
}
