// Match flow: opposition innings (simulated), innings break, your chase, result.
// G holds everything about the match in progress; renderers read it, only this file changes it.
//
// G.mode: 'menu' | 'sim' (overhead opposition innings) | 'break' | 'bat' (your innings) | 'end'
// G.ph (while batting): 'wait' -> 'runup' -> 'flight' -> 'hit' (ball struck) -> 'result' -> next ball
import { TEAMS, ME } from './data/teams.js';
import { BOWLER_TYPES, PITCH, SWING_LEAD } from './config.js';
import { createInnings, addBall, inningsDone, oversText } from './engine/innings.js';
import { makeField } from './engine/field.js';
import { simBall, toResult } from './engine/sim.js';
import { newDelivery, ballAt, timingWindows, judge, shotPath, passResult } from './engine/delivery.js';
import * as store from './save.js';
import { sfx, unlock, setMuted, isMuted } from './audio.js';
import { hud } from './ui/hud.js';
import * as ui from './ui/screens.js';
import { shotFor, poseParams } from './render/batter.js';

let G = { mode: 'menu', F: [] };
let clock = 0, paused = true;
export const getG = () => G;
export const now = () => clock;
export const isPaused = () => paused;
export function tick(dt) { if (!paused) clock += dt; }

// ---------- match ----------
export function startMatch() {
  unlock();
  const S = store.get().settings, opp = TEAMS[S.opp] || TEAMS[0];
  G = { mode: 'sim', opp, F: makeField(3), ban: null, pop: null, cur: null, ps: now(), wait: 1.2, settings: { ...S } };
  G.A = createInnings(opp, ME, S.ov, S.wk, 0);
  G.I = G.A;
  ui.hideOverlays(); ui.setInMatch(true); ui.setSkip(true); ui.showBats(false);
  paused = false; hud(G);
}

export function skipSim() {
  if (G.mode !== 'sim') return;
  if (G.cur) { addBall(G.A, toResult(G.cur)); G.cur = null; }
  while (!inningsDone(G.A)) addBall(G.A, toResult(simBall(G.F, G.opp.st)));
  endSim();
}

function endSim() {
  G.mode = 'break'; ui.setSkip(false); hud(G);
  const A = G.A, tg = A.runs + 1;
  showCard('Innings break', `${G.opp.n} made ${A.runs}/${A.wkts} from ${oversText(A.balls)} overs. You need ${tg} to win.`, [ui.battingTab(A), ui.bowlingTab(A, 'Your bowling')], () => {
    G.B = createInnings(ME, G.opp, G.settings.ov, G.settings.wk, tg);
    G.I = G.B; G.mode = 'bat'; G.F = makeField(G.opp.st + 1);
    ui.showBats(true); G.ph = 'wait'; G.ps = now(); G.d = null; hud(G);
  });
}

function showCard(h, p, tabs, go) { paused = true; ui.showCard(h, p, tabs, go); }

// ---------- batting ----------
function startBall() {
  const I = G.B;
  G.d = newDelivery(I.bw[I.cb].type, G.opp.st);
  G.win = timingWindows(G.opp.st);
  G.thit = G.d.thit;
  G.ph = 'runup'; G.t0 = now(); G.rel = G.t0 + BOWLER_TYPES[G.d.type].ru + 0.2;
  G.sw = null; G.res = false; G.miss = false; G.out = null; G.bowled = null; G.force = null; G.pop = null; G.note = null; G.relaxAt = null; G.ct = null;
  hud(G);
}

export function shot(side) {
  unlock(); ui.flashPress(side);
  if (G.mode !== 'bat' || G.ph !== 'flight' || G.sw) return;
  const t = now() - G.rel;
  if (t < 0.05) return;
  G.sw = { side, t, at: now(), shot: shotFor(G.d, side), from: poseParams(G, now()) };   // swing starts from the pose on screen
}

function contact() {
  const dt = G.sw.t + SWING_LEAD - G.thit;
  const j = judge(G.d, G.sw.side, dt, G.win);
  G.tim = j.label;
  if (j.miss) { G.miss = true; G.force = j.force || null; return; }
  const r = j.outcome;
  G.res = true; G.ct = now() - G.rel;   // when contact happened, so the hit ball starts where the ball was drawn
  G.out = shotPath(G.F, G.d, G.sw.side, r, dt / G.win.q);
  G.ph = 'hit'; G.ps = now();
  sfx(r === 'C' || r === 0 ? 'edge' : 'crack');
  // The run number pops as the ball lands (about 1 s after contact in the reference); a catch shows when taken.
  if (r === 'C') { G.pop = { txt: 'OUT', col: '#ffffff', t: now() + G.out.dur * 0.9, out: true }; G.note = { txt: 'Caught at ' + G.F[G.out.catcher].n, t: now() + G.out.dur * 0.9 }; }
  else if (r !== 0) G.pop = { txt: String(r), col: '#e8241c', t: now() + G.out.dur * 0.75, out: false };
}

function passed() {
  G.res = true;
  const { res, bowled } = passResult(G.d, !!G.sw, G.force);
  if (bowled) G.bowled = now();
  if (res.how) { G.pop = { txt: 'OUT', col: '#ffffff', t: now(), out: true }; G.note = { txt: res.how.startsWith('b') ? 'Bowled' : 'LBW', t: now() + 0.2 }; }
  if (res.wide) G.note = { txt: 'Wide', t: now() };
  finish(res);
}

function finish(res) {
  addBall(G.B, res);
  if (res.runs >= 4) sfx('crowd');
  if (res.how) sfx('wicket');
  G.ph = 'result'; G.ps = now(); G.relaxAt = now() + 0.5; hud(G);
}

function nextBall() {
  const I = G.B;
  if (inningsDone(I)) return endMatch();
  if (I.balls % 6 === 0 && I.balls > 0 && G.lastCard !== I.balls) {
    G.lastCard = I.balls; G.F = makeField(G.opp.st + 1);
    const nb = I.bw[I.cb];
    showCard(`End of over ${I.balls / 6}`, `${I.runs}/${I.wkts}. Need ${I.tg - I.runs} from ${I.ov * 6 - I.balls} balls. Next bowler: ${nb.n} (${nb.type}).`, [ui.battingTab(I, 'Your batting'), ui.bowlingTab(I)], () => { G.ph = 'wait'; G.ps = now(); });
    return;
  }
  G.ph = 'wait'; G.ps = now();
}

function endMatch() {
  G.mode = 'end'; G.ph = 'end'; paused = true; ui.showBats(false);
  const A = G.A, B = G.B, left = B.ov * 6 - B.balls, R = store.get().record;
  let h, p;
  if (B.runs >= B.tg) { R.w++; const w = B.wk - B.wkts; h = 'You won'; p = `${ME.n} won by ${w} wicket${w === 1 ? '' : 's'} with ${left} ball${left === 1 ? '' : 's'} to spare.`; sfx('crowd'); }
  else if (B.runs === A.runs) { R.t++; h = 'Match tied'; p = 'Scores level.'; }
  else { R.l++; const m = A.runs - B.runs; h = 'You lost'; p = `${G.opp.n} won by ${m} run${m === 1 ? '' : 's'}.`; }
  store.save();
  ui.showEnd(h, p, [ui.battingTab(B), ui.battingTab(A), ui.bowlingTab(B), ui.bowlingTab(A)]);
}

// ---------- per-frame update ----------
export function update() {
  if (paused) return;
  const t = now();
  if (G.mode === 'sim') {
    if (!G.cur && t - G.ps >= G.wait) {
      if (inningsDone(G.A)) { endSim(); return; }
      G.cur = simBall(G.F, G.opp.st); G.ps = t;
    } else if (G.cur && t - G.ps >= G.cur.dur + 0.12) {
      const o = G.cur;
      addBall(G.A, toResult(o));
      G.flash = { txt: o.kind === 'wide' ? 'Wd' : o.kind === 'out' ? 'OUT' : String(o.runs), col: o.kind === 'out' ? '#ff5a4e' : o.runs >= 4 ? '#ffcf3a' : '#f4f1e6', t };
      G.cur = null; G.ps = t; G.wait = G.A.balls % 6 === 0 ? 0.6 : 0.22; hud(G);
    }
    return;
  }
  if (G.mode !== 'bat') return;
  if (G.ph === 'wait' && t - G.ps >= 0.7) startBall();
  else if (G.ph === 'runup' && t >= G.rel) G.ph = 'flight';
  if (G.ph === 'flight') {
    const tb = t - G.rel, b = ballAt(G.d, tb);
    if (G.sw && !G.res && !G.miss && tb >= Math.max(G.thit, G.sw.t + SWING_LEAD) + 0.01) contact();
    if (G.ph === 'flight' && !G.res && b.z <= PITCH.stumpsZ - 0.03) {
      if (G.sw && !G.miss) contact();          // a late swing started before the ball passed: judge it now
      if (G.ph === 'flight' && !G.res) passed();
    }
  } else if (G.ph === 'hit' && t - G.ps >= G.out.dur) {
    const o = G.out; finish(o.kind === 'out' ? { how: o.how } : { runs: o.runs }); G.out = o;
  } else if (G.ph === 'result' && t - G.ps >= (G.pop ? 1.1 : 0.8)) { G.out = null; nextBall(); }
}

// ---------- menu, pause, sound ----------
export function openMenu() {
  if (G.mode !== 'sim' && G.mode !== 'bat' && G.mode !== 'break') return;
  paused = true; G.pausedFromCard = ui.cardOpen(); ui.showPause();
}
export function resume() {
  unlock();
  if (G.pausedFromCard) { ui.showCardAgain(); paused = true; } else { ui.hideOverlays(); paused = false; }
}
export function quit() {
  G = { mode: 'menu', F: [] }; paused = true;
  ui.showBats(false); ui.setSkip(false); ui.setInMatch(false); ui.showHome();
}
export function cardDone(go) { paused = false; if (go) go(); }
export function toggleMute() { setMuted(!isMuted()); store.get().settings.muted = isMuted(); store.save(); ui.setMuteIcon(isMuted()); }
export function applySettings() { setMuted(store.get().settings.muted); ui.setMuteIcon(isMuted()); }
