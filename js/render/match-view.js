// The batting view: low camera behind the stumps. Reads game state G; never changes it.
import { view, project as P, line, lerpP, pill } from './view.js';
import { drawFigure, drawFigureAt, STAND, runnerPose } from './rig.js';
import { background } from './stadium.js';
import { BOWLER_TYPES, PITCH, CAMERA } from '../config.js';
import { ballAt, ballAtZ } from '../engine/delivery.js';
import { clamp, lerp, D2R } from '../util.js';

const BATTER_X = -0.6;

// ---- poses ----
function bowlerPose(G, t) {
  const B = G.d ? BOWLER_TYPES[G.d.type] : BOWLER_TYPES.medium, RU = B.ru, u0 = t - (G.t0 || 0);
  let x = 0.9, z = B.z0, ph = 0, al = null;
  if (G.mode !== 'bat' || G.ph === 'wait' || !(u0 >= 0)) { /* waiting at the top of the run-up */ }
  else if (u0 < RU) { const u = u0 / RU; z = lerp(B.z0, 20.8, u); x = lerp(0.9, 0.45, u); ph = u0 * 15; }
  else if (u0 < RU + 0.2) { const u = (u0 - RU) / 0.2; z = lerp(20.8, 20, u); x = 0.45; al = lerp(0.2, Math.PI, u); }
  else { const u = Math.min(1, (u0 - RU - 0.2) / 0.6); z = lerp(20, 18.3, u); x = lerp(0.45, 1.1, u); al = Math.PI + u * Math.PI * 0.9; }
  if (al === null) return { x, z, J: ph ? runnerPose(ph) : STAND };
  const sh = [-0.18, 1.48], hb = [sh[0] - 0.25 * Math.sin(al) * 0.7, sh[1] - 0.7 * Math.cos(al)];
  return { x, z, J: { fb: [-.12, 0], kb: [-.1, .5], ff: [.14, .1], kf: [.14, .55], hip: [0, .95], neck: [0, 1.5], head: [0, 1.68], eb: [(sh[0] + hb[0]) / 2 - .05, (sh[1] + hb[1]) / 2], hb, ef: [.3, 1.55 - .4 * (al / Math.PI - .5)], hf: [.32, 1.8 - .8 * (al / Math.PI - .5)] } };
}

// Batter: hands swing on a circle around the shoulder (psi), the bat rotates around the hands (phi).
// Stance -> backlift in the first 35% of the swing, then the drive (off) or pull (leg) follow-through.
export function batterPose(G, t) {
  let psi = 28, phi = 12, fw = 0;
  const sw = G.sw;
  if (sw) {
    const u = clamp((t - sw.at) / 0.26, 0, 1), e = 1 - (1 - u) ** 2;
    fw = clamp((t - sw.at) / 0.12, 0, 1);
    if (sw.side === 'off') { psi = -30 + 170 * e; phi = -140 + 300 * e; } else { psi = -30 + 210 * e; phi = -140 + 370 * e; }
    if (u < 0.35) { const k = u / 0.35; psi = lerp(28, -30, k); phi = lerp(12, -140, k); }
  } else if (G.mode === 'bat' && G.ph === 'flight') {
    const l = clamp((t - G.rel) / 0.4, 0, 1); psi = lerp(28, 10, l); phi = lerp(12, -40, l);
  }
  const off = sw && sw.side === 'off', leg = sw && sw.side === 'leg';
  const ffx = 0.22 + (off ? 0.22 * fw : leg ? -0.05 * fw : 0), fbx = -0.12 + (leg ? -0.12 * fw : 0), hipx = 0.04 + (off ? 0.1 * fw : leg ? -0.05 * fw : 0);
  const sh = [hipx + 0.07, 1.3], hands = [sh[0] + 0.4 * Math.sin(psi * D2R), sh[1] - 0.4 * Math.cos(psi * D2R)];
  const tip = [hands[0] + 0.85 * Math.sin(phi * D2R), hands[1] - 0.85 * Math.cos(phi * D2R)];
  const grip = [hands[0] + 0.2 * Math.sin(phi * D2R), hands[1] - 0.2 * Math.cos(phi * D2R)];
  const J = {
    fb: [fbx, 0], kb: [(fbx + hipx) / 2 + 0.04, 0.48], ff: [ffx, 0], kf: [(ffx + hipx) / 2 + 0.06, 0.5 - (off ? 0.06 * fw : 0)],
    hip: [hipx, 0.92 - (off ? 0.05 * fw : 0)], neck: [hipx + 0.08, 1.42], head: [hipx + 0.13, 1.6],
    eb: [(sh[0] + hands[0]) / 2 - 0.1, (sh[1] + hands[1]) / 2 + 0.03], hb: hands, ef: [(sh[0] + hands[0]) / 2 + 0.05, (sh[1] + hands[1]) / 2 - 0.05], hf: hands,
  };
  return { J, bat: { hands, grip, tip } };
}

// ---- pieces ----
function drawBatter(c, G, t) {
  const team = G.I.bat, { J, bat } = batterPose(G, t);
  drawFigureAt(c, BATTER_X, 0, J, { body: team.c, legs: team.c, acc: team.c2, pads: true, gloves: true, cap: team.c, grille: true });
  const s = P(BATTER_X, 0, 0).s, a = P(BATTER_X + bat.hands[0], bat.hands[1], 0), g = P(BATTER_X + bat.grip[0], bat.grip[1], 0), b = P(BATTER_X + bat.tip[0], bat.tip[1], 0);
  c.lineCap = 'butt';
  c.strokeStyle = '#b8322a'; c.lineWidth = Math.max(2, 0.045 * s); c.beginPath(); line(c, a, g); c.stroke();
  c.strokeStyle = '#ecd29a'; c.lineWidth = Math.max(4, 0.11 * s); c.beginPath(); line(c, g, b); c.stroke();
  c.strokeStyle = 'rgba(140,90,40,.55)'; c.lineWidth = Math.max(1, 0.025 * s); c.beginPath(); line(c, lerpP(g, b, 0.15), b); c.stroke();
  c.lineCap = 'round';
}

function drawStumps(c, z, t, fly) {
  const s = P(0, 0, z).s;
  [-0.114, 0, 0.114].forEach((x, i) => {
    let dx = 0, tilt = 0;
    if (fly != null) { const k = clamp((t - fly) / 0.4, 0, 1); tilt = (i - 1) * 0.5 * k + (i === 1 ? -0.4 * k : 0); dx = (i - 1) * 0.08 * k; }
    const a = P(x + dx, 0, z), b = P(x + dx + Math.sin(tilt) * 0.71, Math.cos(tilt) * 0.71, z);
    c.lineCap = 'butt'; c.strokeStyle = '#1d1d1d'; c.lineWidth = Math.max(1.5, 0.045 * s); c.beginPath(); line(c, a, b); c.stroke();
    c.strokeStyle = '#d8342b'; c.beginPath(); line(c, lerpP(a, b, 0.72), lerpP(a, b, 0.86)); c.stroke(); c.lineCap = 'round';
  });
  let by = 0.73, bxo = 0;
  if (fly != null) { const k = t - fly; by = Math.max(0, 0.73 + 3 * k - 6 * k * k); bxo = k * 0.8; }
  const a = P(-0.12 + bxo, by, z), b = P(0.12 + bxo, by, z);
  c.strokeStyle = '#d8342b'; c.lineWidth = Math.max(1.2, 0.03 * s); c.beginPath(); line(c, a, b); c.stroke();
}

function drawBall(c, b) {
  if (b.z < -6) return;
  const g = P(b.x, 0, b.z), p = P(b.x, b.y, b.z), r = Math.max(2.2, 0.075 * p.s);
  if (p.x < -20 || p.x > view.W + 20 || p.y < -20) return;
  if (b.y < 6) { c.fillStyle = 'rgba(0,0,0,.75)'; c.beginPath(); c.ellipse(g.x, g.y, r * 1.1, r * 0.45, 0, 0, 7); c.fill(); }
  c.fillStyle = '#fffdf5'; c.strokeStyle = 'rgba(0,0,0,.3)'; c.lineWidth = 1; c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.fill(); c.stroke();
}

// Ball position after it is hit (visual only; the outcome was decided at contact).
function hitBall(G, t) {
  const o = G.out, u = clamp((t - G.ps) / o.dur, 0, 1), th = o.ang * D2R, d = 1 + o.dist * (1 - (1 - u) ** 1.5);
  const caught = o.kind === 'out';
  const y = o.loft || caught ? 0.8 + u * (caught ? 18 : 26) - (caught ? 12 * u * u : 0) : 0.15 + 0.3 * Math.abs(Math.sin(u * 8)) * (1 - u);
  return { x: -0.1 + Math.sin(th) * d * 0.9, y, z: PITCH.hitZ + Math.cos(th) * d / CAMERA.depthStretch * 1.6 };
}

// Fielders in front of the bat are placed in screen space along the boundary edge.
function fielderScreen(f) {
  const { W, H } = view, hor = CAMERA.horizon * H;
  return { x: W / 2 + Math.sin(f.a * D2R) * (f.d / PITCH.boundary) * W * 0.62, y: hor + 0.012 * H + 0.04 * H * (1 - f.d / 70), sc: 0.032 * H };
}

function drawPop(c, G, t) {
  if (!G.pop || t < G.pop.t) return;
  const { W, H } = view, k = t - G.pop.t, a = clamp(1.6 - k, 0, 1);
  if (a <= 0) return;
  const h = P(-0.3, 2.05, 0);
  c.save(); c.globalAlpha = a; c.textAlign = 'center';
  const sz = Math.min(0.16 * H, 0.09 * W) * (k < 0.12 ? 0.7 + 2.5 * k : 1);
  c.font = `400 ${sz}px 'Bowlby One SC',sans-serif`; c.lineJoin = 'round'; c.lineWidth = sz * 0.16;
  c.strokeStyle = G.pop.out ? '#c8241c' : '#ffffff';
  const y = h.y - k * 0.05 * H;
  c.strokeText(G.pop.txt, h.x, y); c.fillStyle = G.pop.col; c.fillText(G.pop.txt, h.x, y);
  c.restore();
}

export function drawMatch(c, G, t) {
  const { W, H } = view, I = G.I;
  c.drawImage(background(), 0, 0, W, H);
  G.F.filter(f => !f.k && Math.abs(f.a) < 78).forEach(f => { const p = fielderScreen(f); drawFigure(c, p.x, p.y, p.sc, STAND, { body: I.bowl.c, legs: '#f4f1e6' }); });
  drawStumps(c, PITCH.farStumpsZ, t, null);
  drawFigureAt(c, -1.0, 21.4, STAND, { body: '#f4f1e6', legs: '#2a2a2a', cap: '#2a2a2a' });   // umpire
  if (G.mode === 'bat') { const b = bowlerPose(G, t); drawFigureAt(c, b.x, b.z, b.J, { body: I.bowl.c, legs: '#f4f1e6', acc: I.bowl.c2 }); }
  else drawFigureAt(c, 0.9, 30, STAND, { body: I.bowl.c, legs: '#f4f1e6' });

  let ball = null;
  if (G.mode === 'bat' && G.ph === 'flight') ball = ballAt(G.d, t - G.rel);
  if (G.mode === 'bat' && G.ph === 'result' && !G.out && !G.bowled && t - G.ps < 0.3) ball = ballAtZ(G.d, Math.max(-6, PITCH.stumpsZ - (t - G.ps) * 25));
  if (G.mode === 'bat' && G.ph === 'hit') ball = hitBall(G, t);
  if (ball && ball.z > 0.25) drawBall(c, ball);
  drawBatter(c, G, t);
  if (ball && ball.z <= 0.25) drawBall(c, ball);
  drawStumps(c, PITCH.stumpsZ, t, G.bowled);

  drawPop(c, G, t);
  if (G.note && t >= G.note.t && t - G.note.t < 1.8) pill(c, G.note.txt, W / 2, H * 0.62);
  if (G.mode === 'bat' && G.ph === 'runup' && G.d && G.d.slow) pill(c, 'Slower ball', W / 2, H * 0.62);
  if (G.mode === 'bat' && G.ph === 'result' && G.d && !G.note && t - G.ps < 1.2) pill(c, G.d.kmh + ' km/h', W / 2, H * 0.62);
}
