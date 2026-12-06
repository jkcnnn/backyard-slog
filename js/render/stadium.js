// The static ground: stands, crowd, boards, outfield and pitch. Drawn once per stage size into an
// offscreen canvas, then copied each frame. Colours come from a venue object so the stadiums phase
// can add presets and team colours without changing this code.
import { view, project as P, line } from './view.js';
import { CAMERA } from '../config.js';

export const DEFAULT_VENUE = {
  boardText: 'BACKYARD SLOG',
  stand: ['#3b3440', '#4d4652'], balcony: ['#f3ead8', '#cbbb9c'], wall: ['#efe4cf', '#e2d3b6'],
  pillar: ['#bfae8f', '#f5ecdc', '#a8987a'], boards: ['#e0453a', '#a8211b'],
  grass: ['#3f9a3a', '#4fae45'], pitch: ['#cfb37a', '#e0c690'],
};

const SHIRTS = ['#e9e2d0', '#d24b3f', '#2f7fd0', '#ffcf3a', '#9ad0ff', '#4a4a5a', '#f08c5a', '#6bbf59', '#ffffff', '#b05fc4', '#1d4fc4'];
const SKINS = ['#f1c9a5', '#d9a679', '#a8754f', '#6e4a32', '#e8b48c'];

function noiseDots(c, x0, y0, w, h, n, cols, sz) {
  for (let i = 0; i < n; i++) { c.fillStyle = cols[i % cols.length]; c.fillRect(x0 + Math.random() * w, y0 + Math.random() * h, sz, sz); }
}

let cache = null;
export function background(venue = DEFAULT_VENUE) {
  const { W, H } = view;
  if (cache && cache.W === W && cache.H === H && cache.venue === venue && !cache.stale) return cache.canvas;
  const d = Math.min(2, window.devicePixelRatio || 1), canvas = document.createElement('canvas');
  canvas.width = Math.round(W * d); canvas.height = Math.round(H * d);
  const c = canvas.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0);
  draw(c, W, H, venue);
  cache = { W, H, venue, canvas };
  return canvas;
}
// Call when web fonts finish loading so the board text is redrawn in the right font.
export function invalidateBackground() { if (cache) cache.stale = true; }

function draw(c, W, H, v) {
  const hor = CAMERA.horizon * H;
  // roof and back wall
  let g = c.createLinearGradient(0, 0, 0, hor);
  g.addColorStop(0, '#2a2530'); g.addColorStop(0.05, v.wall[0]); g.addColorStop(1, v.wall[1]);
  c.fillStyle = g; c.fillRect(0, 0, W, hor);
  // three tiers of seated crowd
  const tiers = [[0.03, 0.135, 5], [0.155, 0.27, 5], [0.29, 0.395, 6]], px = Math.max(2.2, W / 230);
  tiers.forEach(([a, b, rows]) => {
    const y0 = a * H, y1 = b * H, rh = (y1 - y0) / rows;
    g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, v.stand[0]); g.addColorStop(1, v.stand[1]);
    c.fillStyle = g; c.fillRect(0, y0, W, y1 - y0);
    for (let r = 0; r < rows; r++) {
      const yy = y0 + r * rh;
      c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(0, yy + rh * 0.82, W, rh * 0.18);
      for (let x = Math.random() * px; x < W; x += px * 1.6 + Math.random() * px * 0.6) {
        if (Math.random() < 0.08) continue;
        c.fillStyle = SHIRTS[Math.floor(Math.random() * SHIRTS.length)]; c.fillRect(x, yy + rh * 0.45, px * 1.3, rh * 0.45);
        c.fillStyle = SKINS[Math.floor(Math.random() * SKINS.length)]; c.beginPath(); c.arc(x + px * 0.65, yy + rh * 0.32, px * 0.55, 0, 7); c.fill();
      }
    }
    g = c.createLinearGradient(0, y1, 0, y1 + 0.018 * H); g.addColorStop(0, v.balcony[0]); g.addColorStop(1, v.balcony[1]);
    c.fillStyle = g; c.fillRect(0, y1, W, 0.018 * H);
    c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(0, y1 + 0.018 * H, W, 0.004 * H);
  });
  [0.07, 0.34, 0.66, 0.93].forEach(p => {
    const x = p * W, pw = 0.026 * W;
    g = c.createLinearGradient(x - pw / 2, 0, x + pw / 2, 0);
    g.addColorStop(0, v.pillar[0]); g.addColorStop(0.45, v.pillar[1]); g.addColorStop(1, v.pillar[2]);
    c.fillStyle = g; c.fillRect(x - pw / 2, 0, pw, hor - 0.02 * H);
    c.fillStyle = '#d9ccb2'; c.fillRect(x - pw * 0.7, hor - 0.035 * H, pw * 1.4, 0.015 * H);
  });
  // sightscreen and advertising boards
  c.fillStyle = '#0f1322'; c.fillRect(W / 2 - 0.045 * W, hor - 0.085 * H, 0.09 * W, 0.085 * H);
  c.strokeStyle = '#5b6170'; c.lineWidth = 2; c.strokeRect(W / 2 - 0.045 * W, hor - 0.085 * H, 0.09 * W, 0.085 * H);
  g = c.createLinearGradient(0, hor - 0.028 * H, 0, hor); g.addColorStop(0, v.boards[0]); g.addColorStop(1, v.boards[1]);
  c.fillStyle = g; c.fillRect(0, hor - 0.028 * H, W, 0.028 * H);
  c.font = `700 ${0.017 * H}px 'Barlow Condensed',sans-serif`; c.fillStyle = 'rgba(255,255,255,.85)'; c.textAlign = 'center';
  for (let x = 0.12; x < 1; x += 0.25) { if (Math.abs(x - 0.5) < 0.15) continue; c.fillText(v.boardText, x * W, hor - 0.008 * H); }
  // outfield with mowing stripes fanning out from the far end
  g = c.createLinearGradient(0, hor, 0, H); g.addColorStop(0, v.grass[0]); g.addColorStop(1, v.grass[1]);
  c.fillStyle = g; c.fillRect(0, hor, W, H - hor);
  c.save(); c.beginPath(); c.rect(0, hor, W, H - hor); c.clip(); c.fillStyle = 'rgba(255,255,255,.07)';
  for (let i = -16; i < 16; i += 2) {
    const a0 = i * 0.1, a1 = (i + 1) * 0.1, LL = H * 3;
    c.beginPath(); c.moveTo(W / 2, hor); c.lineTo(W / 2 + Math.tan(a0) * LL, hor + LL); c.lineTo(W / 2 + Math.tan(a1) * LL, hor + LL); c.fill();
  }
  noiseDots(c, 0, hor, W, H - hor, Math.round(W * H / 90), ['rgba(20,70,20,.18)', 'rgba(190,230,140,.14)'], Math.max(1, W / 700));
  c.restore();
  c.fillStyle = 'rgba(0,0,0,.15)'; c.fillRect(0, hor, W, 0.008 * H);
  c.strokeStyle = 'rgba(255,255,255,.85)'; c.lineWidth = Math.max(1.5, 0.004 * H);
  c.beginPath(); c.moveTo(0, hor + 0.014 * H); c.lineTo(W, hor + 0.014 * H); c.stroke();
  // pitch, grain, worn patches, creases
  const pc = [P(-1.5, 0, -3), P(1.5, 0, -3), P(1.5, 0, 21.5), P(-1.5, 0, 21.5)];
  c.save(); c.beginPath(); pc.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y)); c.closePath();
  g = c.createLinearGradient(0, pc[2].y, 0, pc[0].y); g.addColorStop(0, v.pitch[0]); g.addColorStop(1, v.pitch[1]);
  c.fillStyle = g; c.fill(); c.clip();
  noiseDots(c, 0, pc[2].y, W, H - pc[2].y, Math.round(W * H / 40), ['rgba(120,90,45,.22)', 'rgba(255,245,220,.25)', 'rgba(150,115,60,.18)'], Math.max(1, W / 800));
  [[1.5, 1.1, 0.5], [5, 1, 0.35], [18.5, 0.9, 0.4]].forEach(([z, wd, al]) => {
    const a = P(0, 0, z), gg = c.createRadialGradient(a.x, a.y, 0, a.x, a.y, wd * a.s);
    gg.addColorStop(0, `rgba(150,112,62,${al})`); gg.addColorStop(1, 'rgba(150,112,62,0)');
    c.fillStyle = gg; c.beginPath(); c.ellipse(a.x, a.y, wd * a.s, wd * a.s * 0.35, 0, 0, 7); c.fill();
  });
  c.restore();
  c.strokeStyle = 'rgba(40,90,30,.5)'; c.lineWidth = 2; c.beginPath(); line(c, pc[0], pc[3]); line(c, pc[1], pc[2]); c.stroke();
  c.strokeStyle = 'rgba(255,255,255,.95)'; c.lineWidth = Math.max(1.5, 0.005 * H); c.beginPath();
  line(c, { x: 0, y: P(0, 0, 0).y }, { x: W, y: P(0, 0, 0).y });
  line(c, P(-1.32, 0, -1.22), P(1.32, 0, -1.22)); line(c, P(-1.32, 0, -1.8), P(-1.32, 0, 0)); line(c, P(1.32, 0, -1.8), P(1.32, 0, 0));
  line(c, P(-1.83, 0, 18.9), P(1.83, 0, 18.9)); line(c, P(-1.32, 0, 20.12), P(1.32, 0, 20.12));
  c.stroke();
}
