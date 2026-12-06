// Overhead view of the whole ground, used for the simulated opposition innings.
import { view, line } from './view.js';
import { PITCH } from '../config.js';
import { fielderXY } from '../engine/field.js';
import { clamp, lerp, D2R } from '../util.js';

const CROWD = Array.from({ length: 900 }, () => ({ u: Math.random(), v: Math.random(), c: ['#e9e2d0', '#d24b3f', '#2f7fd0', '#ffcf3a', '#9ad0ff', '#3b3b4a', '#f08c5a', '#6bbf59'][Math.floor(Math.random() * 8)] }));

export function drawOverhead(c, G, t) {
  const { W, H } = view, I = G.I, o = G.cur;
  const cx = W / 2, cy = H * 0.6, sc = H * 0.34 / 72, P2 = (x, y) => ({ x: cx + x * sc, y: cy - y * sc });
  c.fillStyle = '#22314d'; c.fillRect(0, 0, W, H);
  CROWD.forEach(p => { const a = p.u * Math.PI * 2, r = (74 + p.v * 16) * sc; c.fillStyle = p.c; c.fillRect(cx + Math.cos(a) * r, cy + Math.sin(a) * r, 2, 2.5); });
  c.save(); c.beginPath(); c.arc(cx, cy, 72 * sc, 0, 7); c.clip();
  c.fillStyle = '#3a9a3e'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#45a848'; for (let x = -72; x < 72; x += 12) c.fillRect(cx + x * sc, 0, 6 * sc, H);
  c.restore();
  c.strokeStyle = 'rgba(255,255,255,.9)'; c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, PITCH.boundary * sc, 0, 7); c.stroke();
  c.setLineDash([4, 6]); c.strokeStyle = 'rgba(255,255,255,.4)'; c.beginPath(); c.arc(cx, cy, 27 * sc, 0, 7); c.stroke(); c.setLineDash([]);
  const a = P2(-1.5, 22), b = P2(1.5, -2.5); c.fillStyle = '#d9c48f'; c.fillRect(a.x, a.y, b.x - a.x, b.y - a.y);

  const u = o ? clamp((t - G.ps) / o.dur, 0, 1) : 0, th = o ? o.ang * D2R : 0;
  const along = o ? o.dist * (o.loft ? u : 1 - (1 - u) ** 2) : 0, bp = { x: Math.sin(th) * along, y: Math.cos(th) * along };
  const rr = Math.max(4, 1.4 * sc);
  const dot = (p, col) => { const q = P2(p.x, p.y); c.fillStyle = col; c.strokeStyle = '#f4f1e6'; c.lineWidth = 2; c.beginPath(); c.arc(q.x, q.y, rr, 0, 7); c.fill(); c.stroke(); };
  G.F.forEach((f, i) => {
    let p = fielderXY(f);
    if (o && i === o.catcher) { const k = clamp(u / 0.9, 0, 1); p = { x: lerp(p.x, Math.sin(th) * o.dist, k), y: lerp(p.y, Math.cos(th) * o.dist, k) }; }
    else if (o && i === o.chaser) { const k = u * 0.6; p = { x: lerp(p.x, bp.x, k), y: lerp(p.y, bp.y, k) }; }
    dot(p, I.bowl.c);
  });
  dot({ x: 0, y: 0 }, I.bat.c); dot({ x: 0.9, y: 19 }, I.bat.c); dot({ x: 1.2, y: 17.5 }, I.bowl.c);
  if (o && o.flash) { const q = P2(0, -1.2); c.strokeStyle = '#ff5a4e'; c.lineWidth = 3; c.beginPath(); c.arc(q.x, q.y, rr + 6 + u * 14, 0, 7); c.stroke(); }
  if (o && !o.flash && o.kind !== 'wide') {
    const o0 = P2(0, 0), bq = P2(bp.x, bp.y);
    c.setLineDash([3, 5]); c.strokeStyle = 'rgba(255,255,255,.55)'; c.lineWidth = 1.5; c.beginPath(); line(c, o0, bq); c.stroke(); c.setLineDash([]);
    let h = 0; if (o.loft && o.carry && along < o.carry) { const k = along / o.carry; h = 4 * k * (1 - k) * o.carry * 0.3; }
    c.fillStyle = 'rgba(0,0,0,.3)'; c.beginPath(); c.arc(bq.x, bq.y, 3.5, 0, 7); c.fill();
    c.fillStyle = '#fffdf5'; c.strokeStyle = '#222'; c.lineWidth = 1; c.beginPath(); c.arc(bq.x, bq.y - h * sc * 0.5, 3.5 + h * 0.12, 0, 7); c.fill(); c.stroke();
  }
  if (G.flash && t - G.flash.t < 1) {
    const k = t - G.flash.t, sz = 0.1 * H, y = cy - 20 * sc - k * 0.04 * H;
    c.save(); c.globalAlpha = clamp(1.2 - k, 0, 1); c.textAlign = 'center'; c.font = `400 ${sz}px 'Bowlby One SC',sans-serif`;
    c.lineJoin = 'round'; c.lineWidth = sz * 0.16; c.strokeStyle = '#0f1d33';
    c.strokeText(G.flash.txt, cx + 30 * sc, y); c.fillStyle = G.flash.col; c.fillText(G.flash.txt, cx + 30 * sc, y);
    c.restore();
  }
}
