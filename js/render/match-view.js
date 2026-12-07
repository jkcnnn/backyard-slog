// The batting view: low camera behind the stumps. Reads game state G; never changes it.
//
// Two ways of placing things on screen:
//  - near the pitch (bowler, batter, ball in flight): the 3D camera projection in view.js;
//  - out in the field (fielders, the ball after it is hit): outfieldScreen(), a flattened mapping that
//    matches how the reference footage shows the outfield (fielders spread along the boundary edge).
//    The hit ball blends from the first to the second over its first ~15 m, so ball and fielders meet.
import { view, project as P, line, lerpP, pill } from './view.js';
import { drawFigure, drawFigureAt, drawBat, STAND, READY, CATCH, runnerPose } from './rig.js';
import { batterPose } from './batter.js';
import { background } from './stadium.js';
import { BOWLER_TYPES, PITCH, CAMERA } from '../config.js';
import { ballAt, ballAtZ } from '../engine/delivery.js';
import { fielderXY } from '../engine/field.js';
import { clamp, lerp, D2R } from '../util.js';

const BATTER_X = -0.6;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// ---- outfield mapping (world ground metres, y = distance down the ground) ----
export function outfieldScale(d) { return 0.04 * view.H * Math.pow(60 / Math.max(d, 18), 0.6); }   // pixels per metre
export function outfieldScreen(xw, yw, h = 0) {
  const { W, H } = view, hor = CAMERA.horizon * H, d = Math.hypot(xw, yw), sc = outfieldScale(d);
  const x = W / 2 + (xw / PITCH.boundary) * W * 0.62;
  const yGround = d <= PITCH.boundary
    ? hor + 0.012 * H + 0.24 * H * Math.pow(Math.max(0, 1 - d / 70), 2)
    : hor + 0.012 * H - (d - PITCH.boundary) / 25 * 0.22 * H;      // past the rope: up into the stands
  return { x, y: yGround - h * sc, gy: yGround, sc };
}

// ---- bowler ----
function bowlerPose(G, t) {
  const B = G.d ? BOWLER_TYPES[G.d.type] : BOWLER_TYPES.medium, RU = B.ru, u0 = t - (G.t0 || 0);
  let x = 0.9, z = B.z0, ph = 0, al = null;
  if (G.mode !== 'bat' || G.ph === 'wait' || !(u0 >= 0)) { /* waiting at the top of the run-up */ }
  else if (u0 < RU) { const u = u0 / RU; z = lerp(B.z0, 20.8, u); x = lerp(0.9, 0.45, u); ph = u0 * (G.d && G.d.type === 'spin' ? 11 : 15); }
  else if (u0 < RU + 0.2) { const u = (u0 - RU) / 0.2; z = lerp(20.8, 20, u); x = 0.45; al = lerp(0.2, Math.PI, u); }
  else { const u = Math.min(1, (u0 - RU - 0.2) / 0.6); z = lerp(20, 18.3, u); x = lerp(0.45, 1.1, u); al = Math.PI + u * Math.PI * 0.9; }
  if (al === null) return { x, z, J: ph ? runnerPose(ph) : STAND };
  const sh = [-0.18, 1.56], hb = [sh[0] - 0.25 * Math.sin(al) * 0.75, sh[1] - 0.75 * Math.cos(al)], k = al / Math.PI - 0.5;
  return { x, z, J: { fb: [-.13, 0], kb: [-.11, .54], ff: [.15, .12], kf: [.15, .6], hip: [0, 1.0], neck: [0, 1.58], head: [0, 1.77], eb: [(sh[0] + hb[0]) / 2 - .05, (sh[1] + hb[1]) / 2], hb, ef: [.32, 1.63 - .4 * k], hf: [.34, 1.9 - .8 * k] } };
}

// ---- batter ----
function drawBatter(c, G, t) {
  const team = G.I.bat, { J, bat } = batterPose(G, t), g = P(BATTER_X, 0, 0);
  const style = { body: team.c, legs: team.c, acc: team.c2, sleeve: '#ffffff', pads: true, gloves: true, helmet: team.c, hair: '#6b3b1f', face: 1 };
  drawFigure(c, g.x, g.y, g.s, J, style);
  const hands = { x: g.x + J.hf[0] * g.s, y: g.y - J.hf[1] * g.s };   // top hand at the top of the handle
  drawBat(c, hands, bat, g.s, 1);
  // front glove over the handle
  c.fillStyle = '#151a28'; c.beginPath(); c.arc(hands.x, hands.y, 0.06 * g.s + 1.5, 0, 7); c.fill();
  c.fillStyle = '#ffffff'; c.beginPath(); c.arc(hands.x, hands.y, 0.06 * g.s, 0, 7); c.fill();
}

// ---- stumps and ball ----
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

function ballDot(c, x, y, gx, gy, r, shadow) {
  if (x < -20 || x > view.W + 20 || y < -40) return;
  if (shadow) { c.fillStyle = 'rgba(0,0,0,.7)'; c.beginPath(); c.ellipse(gx, gy, r * 1.1, r * 0.45, 0, 0, 7); c.fill(); }
  c.fillStyle = '#fffdf5'; c.strokeStyle = 'rgba(0,0,0,.35)'; c.lineWidth = 1; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.stroke();
}
function drawDelivery(c, b) {
  if (b.z < -6) return;
  const g = P(b.x, 0, b.z), p = P(b.x, b.y, b.z);
  ballDot(c, p.x, p.y, g.x, g.y, Math.max(2.2, 0.075 * p.s), b.y < 6);
}

// Ball after it is hit. One smooth curve in screen space (a quadratic Bezier) from the contact point
// to where the shot ends: a fielder's hands, the rope, the crowd, or off the edge of the screen for
// shots behind the bat. The end point uses the same outfield mapping as the fielders, so they meet.
function hitBallScreen(G, u) {
  const o = G.out, { W, H } = view, th = o.ang * D2R;
  const cb = G.ct != null ? ballAt(G.d, G.ct) : ballAtZ(G.d, PITCH.hitZ), S = P(cb.x, cb.y, cb.z), Sg = P(cb.x, 0, cb.z);
  const caught = o.kind === 'out', six = o.runs === 6, lofted = caught || six;
  const dist = o.runs === 4 ? Math.min(o.dist, 66) : o.dist;   // fours stop at the rope
  const xe = Math.sin(th) * dist, ye = Math.cos(th) * dist, front = ye > 0 && Math.abs(o.ang) < 100;
  let E, Eg, er;
  if (front) { const f = outfieldScreen(xe, ye, caught ? 2.1 : 0); E = f; Eg = { x: f.x, y: f.gy }; er = Math.max(3, 0.14 * f.sc); }
  else { const side = Math.sign(Math.sin(th)) || 1; E = { x: W / 2 + side * W * 0.75, y: lofted ? -0.3 * H : 1.05 * H }; Eg = { x: E.x, y: 1.05 * H }; er = 8; }
  const lift = six ? 1.2 * H : caught ? 0.6 * H : 0.04 * H;
  const C = { x: (S.x + E.x) / 2, y: Math.min(S.y, E.y) - lift };
  const e = lofted ? 1 - (1 - u) ** 1.25 : 1 - (1 - u) ** 2.2;
  const q = (a, b, c) => (1 - e) * (1 - e) * a + 2 * (1 - e) * e * b + e * e * c;
  let x = q(S.x, C.x, E.x), y = q(S.y, C.y, E.y);
  if (!lofted) y -= Math.abs(Math.sin(e * 5)) * (1 - e) ** 3 * 0.02 * H;   // a couple of small bounces along the ground
  return { x, y, gx: lerp(Sg.x, Eg.x, e), gy: lerp(Sg.y, Eg.y, e), r: lerp(Math.max(3, 0.075 * S.s), er, e), shadow: !lofted || e > 0.85, near: e < 0.08 };
}

// ---- fielders: stand, crouch as the ball is bowled, chase or catch after the hit ----
function drawFielders(c, G, t) {
  const I = G.I, o = G.ph === 'hit' || (G.ph === 'result' && G.out) ? G.out : null;
  const u = o ? (G.ph === 'hit' ? clamp((t - G.ps) / o.dur, 0, 1) : 1) : 0;
  const ready = G.mode === 'bat' && (G.ph === 'flight' || (G.ph === 'runup' && t > G.rel - 0.4));
  const list = [];
  G.F.forEach((f, i) => {
    if (f.k) return;
    let p = fielderXY(f), J = ready ? READY : STAND;
    if (o && (i === o.catcher || i === o.chaser)) {
      const th = o.ang * D2R, end = { x: Math.sin(th) * o.dist, y: Math.cos(th) * o.dist };
      const k = i === o.catcher ? clamp(u / 0.85, 0, 1) : u * 0.7;
      p = { x: lerp(p.x, end.x, k), y: lerp(p.y, end.y, k) };
      J = k < 1 ? runnerPose(t * 16) : (o.kind === 'out' ? CATCH : READY);
      if (o.kind === 'out' && i === o.catcher && G.ph === 'result') J = CATCH;
    }
    if (p.y < 4 || Math.abs(Math.atan2(p.x, p.y)) > 80 * D2R) return;   // behind the bat: off camera
    list.push({ p, J });
  });
  list.sort((a, b) => Math.hypot(b.p.x, b.p.y) - Math.hypot(a.p.x, a.p.y));
  for (const { p, J } of list) {
    const s = outfieldScreen(p.x, p.y);
    drawFigure(c, s.x, s.gy, s.sc, J, { body: I.bowl.c, legs: '#f4f1e6', acc: I.bowl.c2, cap: I.bowl.c, front: true });
  }
}

function drawPop(c, G, t) {
  if (!G.pop || t < G.pop.t) return;
  const { W, H } = view, k = t - G.pop.t, a = clamp(1.8 - k, 0, 1);
  if (a <= 0) return;
  const h = P(-0.3, 2.15, 0);
  c.save(); c.globalAlpha = a; c.textAlign = 'center';
  const sz = Math.min(0.16 * H, 0.09 * W) * (k < 0.12 ? 0.6 + 3.3 * k : 1);
  c.font = `400 ${sz}px 'Bowlby One SC',sans-serif`; c.lineJoin = 'round'; c.lineWidth = sz * 0.16;
  c.strokeStyle = G.pop.out ? '#c8241c' : '#ffffff';
  c.strokeText(G.pop.txt, h.x, h.y); c.fillStyle = G.pop.col; c.fillText(G.pop.txt, h.x, h.y);
  c.restore();
}

export function drawMatch(c, G, t) {
  const { W, H } = view, I = G.I;
  c.drawImage(background(), 0, 0, W, H);
  drawStumps(c, PITCH.farStumpsZ, t, null);
  drawFigureAt(c, -1.0, 21.4, STAND, { body: '#f4f1e6', legs: '#2a2a2a', cap: '#f4f1e6', sleeve: '#f4f1e6', front: true });   // umpire
  drawFielders(c, G, t);
  const bowl = { body: I.bowl.c, legs: '#f4f1e6', acc: I.bowl.c2, cap: I.bowl.c, front: true };
  if (G.mode === 'bat') { const b = bowlerPose(G, t); drawFigureAt(c, b.x, b.z, b.J, bowl); }
  else drawFigureAt(c, 0.9, 30, STAND, bowl);

  // the ball: in flight from the bowler, then (if hit) out into the field
  let delivery = null, hit = null;
  if (G.mode === 'bat' && G.ph === 'flight') delivery = ballAt(G.d, t - G.rel);
  if (G.mode === 'bat' && G.ph === 'result' && !G.out && !G.bowled && t - G.ps < 0.3) delivery = ballAtZ(G.d, Math.max(-6, PITCH.stumpsZ - (t - G.ps) * 25));
  if (G.mode === 'bat' && (G.ph === 'hit' || (G.ph === 'result' && G.out && G.out.kind !== 'out' && G.out.runs !== 6 && t - G.ps < 0.6))) {
    const o = G.out; hit = hitBallScreen(G, G.ph === 'hit' ? clamp((t - G.ps) / o.dur, 0, 1) : 1);
  }
  if (delivery && delivery.z > 0.25) drawDelivery(c, delivery);
  if (hit && !hit.near) ballDot(c, hit.x, hit.y, hit.gx, hit.gy, hit.r, hit.shadow);
  if (G.mode === 'bat' && G.ph === 'result' && G.out && G.out.kind === 'out') {   // the ball held up after a catch
    const o = G.out, th = o.ang * D2R, s = outfieldScreen(Math.sin(th) * o.dist, Math.cos(th) * o.dist, 2.2);
    if (Math.cos(th) > 0 && Math.abs(o.ang) < 80) ballDot(c, s.x, s.y, s.x, s.gy, Math.max(2.2, 0.11 * s.sc), false);
  }
  drawBatter(c, G, t);
  if (delivery && delivery.z <= 0.25) drawDelivery(c, delivery);
  if (hit && hit.near) ballDot(c, hit.x, hit.y, hit.gx, hit.gy, hit.r, hit.shadow);
  drawStumps(c, PITCH.stumpsZ, t, G.bowled);

  drawPop(c, G, t);
  if (G.note && t >= G.note.t && t - G.note.t < 1.8) pill(c, G.note.txt, W / 2, H * 0.62);
  if (G.mode === 'bat' && G.ph === 'runup' && G.d && G.d.slow) pill(c, 'Slower ball', W / 2, H * 0.62);
  if (G.mode === 'bat' && G.ph === 'result' && G.d && !G.note && !G.pop && t - G.ps < 1.2) pill(c, G.d.kmh + ' km/h', W / 2, H * 0.62);
}
