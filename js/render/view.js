// Stage size and the end-on camera projection.
import { CAMERA } from '../config.js';
import { lerp } from '../util.js';

export const view = { W: 1, H: 1 };

// World metres (x sideways, y up, z towards the bowler) to screen pixels; s = pixels per metre there.
export function project(x, y, z) {
  const { W, H } = view;
  const f = CAMERA.focal * W;
  const zv = z > 0 ? z * CAMERA.depthStretch : z;
  const s = f / (zv + CAMERA.distance);
  const camH = (CAMERA.crease - CAMERA.horizon) * H * CAMERA.distance / f;
  return { x: W / 2 + x * s, y: CAMERA.horizon * H + (camH - y) * s, s };
}

export const horizonY = () => CAMERA.horizon * view.H;

export function line(c, a, b) { c.moveTo(a.x, a.y); c.lineTo(b.x, b.y); }
export const lerpP = (a, b, t) => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });

export function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16), f = v => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k);
  return `rgb(${f(n >> 16)},${f(n >> 8 & 255)},${f(n & 255)})`;
}

// Rounded label in the middle of the stage (dismissal type, speed, "Slower ball").
export function pill(c, s, x, y) {
  const fs = Math.max(14, 0.042 * view.H);
  c.font = `600 ${fs}px 'Barlow Condensed',sans-serif`;
  c.textAlign = 'center';
  c.fillStyle = 'rgba(15,29,51,.82)';
  const w = c.measureText(s).width + fs * 1.2, h = fs * 1.6;
  c.beginPath();
  c.roundRect ? c.roundRect(x - w / 2, y - h / 2, w, h, h / 2) : c.rect(x - w / 2, y - h / 2, w, h);
  c.fill();
  c.fillStyle = '#f4f1e6';
  c.fillText(s, x, y + fs * 0.35);
}
