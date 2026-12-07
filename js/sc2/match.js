// A level played with the imported game's own data: its bowlers, its ball flights, and its rules
// table (HittingMatrix.json; the Left and Right tables are for when the batter has stepped across), which for every delivery says when the ball arrives, how wide the
// timing window is, which button plays it, and what happens otherwise. Times are in the game's
// frames (30 per second), counted from the moment the bowler lets go.
import * as A from './assets.js';
import * as S from './scene.js';
import { createInnings, addBall, inningsDone } from '../engine/innings.js';

const FPS = 30, BETWEEN = 2.6;        // seconds of result before the next ball
const WICKETS = 3;                    // wickets in hand for a level
const BALL_DIR = 'assets/BallAnimations/engine_ball_flights_';
const RESULT_FILE = { 6: 'SHOT_RESULTS_FLAMING_sixes', 4: 'SHOT_RESULTS_fours', 3: 'SHOT_RESULTS_threes', 2: 'SHOT_RESULTS_twos', 1: 'SHOT_RESULTS_ones' };
const RESULT_WORD = { 6: 'six', 4: 'four', 3: 'three', 2: 'two', 1: 'one' };
const BOWL_ANIM = { Slow: 'Slow', FingerSpin: 'FingerSpin', WristSpin: 'WristSpin', Medium: 'Medium', Fast: 'Fast', FastSwing: 'Fast', FastReverseSwing: 'Fast' };

export const M = { active: false, paused: false, t: 0 };
let D = null;   // loaded data shared by every level

async function loadAll() {
  if (D) return D;
  const [matrix, batD, bowlD, fieldD, umpD, teams] = await Promise.all([
    A.json('assets/json/HittingMatrix.json'), S.loadSkeleton('batsman'), S.loadSkeleton('bowler'), S.loadSkeleton('fielder'),
    S.loadSkeleton('umpire').catch(() => null), S.teams()]);
  D = { matrix, batD, bowlD, fieldD, umpD, teams };
  return D;
}

const pick = (a, r = Math.random) => a[Math.floor(r() * a.length)];
const evTime = (anim, name) => ((anim && anim.events) || []).find(e => e.name === name)?.time;

// ---- start a level ----
export async function startLevel(level, hooks) {
  M.hooks = hooks;
  const d = await loadAll();
  const bat = d.teams.get(level.batting_team), bowl = d.teams.get(level.bowling_team);
  const overs = Math.max(1, +level.overs || 2);
  const bowlers = bowl.players.filter(p => p.bowlStyle).sort((a, b) => a.bowlOrder - b.bowlOrder);
  const order = (level.bowling_index || '1').split(',').map(n => +n - 1);
  const stadium = await S.loadStadium({ ...S.DEFAULT_STADIUM, ...(level.stadium || {}) });
  const target = level.type === 'chase' ? +level.target : 0;
  const I = createInnings({ ab: bat.short, pl: bat.players.map(p => p.name.trim()) }, { ab: bowl.short, pl: bowl.players.map(p => p.name.trim()), types: [] }, overs, WICKETS, target || null);
  I.bw = bowlers.map(p => ({ n: p.name.trim(), b: 0, r: 0, w: 0, type: p.bowlStyle.replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase() }));
  const overBowler = o => order[o % order.length] ?? 0;
  I.cb = overBowler(0);

  const batter = S.makeSkeleton(d.batD, 'batter_male', S.LAYOUT.batter);
  ['Hair_Base', 'Ponytail_Base', 'Ponytail_Render'].forEach(n => batter.hidden.add(n));   // under the helmet
  await S.applyKit(batter, 'batsman', bat, bat.players[0]);
  const bowler = S.makeSkeleton(d.bowlD, 'Bowler_Male', S.LAYOUT.bowler);
  const umpire = d.umpD ? S.makeSkeleton(d.umpD, (level.stadium && level.stadium.ball) === 'red' ? 'Umpire_red' : 'Umpire_white', S.LAYOUT.umpire) : null;
  const fielders = await Promise.all(S.LAYOUT.fielders.map(async (at, i) => { const f = S.makeSkeleton(d.fieldD, 'Fielder_Male', at); await S.applyKit(f, 'fielder', bowl, bowl.players[i]); return f; }));
  Object.assign(M, {
    active: true, paused: false, t: 0, level, bat, bowl, bowlers, overBowler, stadium, batter, bowler, umpire, fielders,
    I, G: { mode: 'bat', I, A: target ? { bat: { ab: bowl.short }, runs: target - 1 } : null },
    ballColour: (level.stadium && level.stadium.ball) || 'white', stats: { fours: 0, sixes: 0, hits: 0, streak4: 0, best4: 0, streak6: 0, best6: 0 },
    ball: null, done: false,
  });
  await nextBall();
}

async function nextBall() {
  const I = M.I, bw = M.bowlers[I.cb] || M.bowlers[0];
  await applyBowlerKit(bw);
  const style = bw.bowlStyle, want = style === 'Medium' ? 'medium pace' : style.toLowerCase();
  const entries = D.matrix.filter(e => e.STYLE.toLowerCase() === want);
  const e = (M.forceCode && D.matrix.find(x => x.BALL_CODE === M.forceCode)) || pick(entries.length ? entries : D.matrix);   // forceCode: tests only
  const code = String(e.BALL_CODE), pace = { 1: 'slow', 2: 'medium', 3: 'fast' }[code[0]];
  const g = await A.gaf(`${BALL_DIR}BOWLING_${pace}/engine_ball_flights_BOWLING_${pace}_${M.ballColour}.gaf`);
  const seq = g.sequences[code] || Object.values(g.sequences)[0];
  const bowlAnim = BOWL_ANIM[style] || 'Medium', ba = D.bowlD.animations[bowlAnim];
  anchorBowler(bowlAnim, evTime(ba, 'ballThrow') ?? 2.63, g, seq[0]);
  M.ball = {
    e, g, seq, bowlAnim, start: M.t,
    rel: M.t + (evTime(ba, 'ballThrow') ?? 2.63), stance: M.t + (evTime(ba, 'batsmanStance') ?? 2.1),
    tap: null, side: null, resolved: false, batAnim: null, batAt: 0, flight: null, out: null, runs: 0, note: null, broken: false, endAt: null,
  };
  M.hooks.ballStarted && M.hooks.ballStarted();
}
// Place the bowler so his bowling hand is exactly where the ball flight starts at the moment he lets
// go, and his feet are on the ground under it (the ball's shadow at release).
function anchorBowler(anim, at, g, f0) {
  const st = g.frames[f0], ball = st && st.get(5), shadow = st && st.get(4);
  if (!ball || !shadow) return;
  const sk = M.bowler;
  sk.x = 0; sk.y = 0; sk.scale = 1;
  S.pose(sk, anim, at);
  const h = sk.bone('Hand_R'), feet = Math.min(sk.bone('Foot_L').wy, sk.bone('Foot_R').wy);
  const s = (shadow.m[5] - ball.m[5]) / (h.wy - feet);
  sk.scale = s; sk.x = ball.m[4] - h.wx * s; sk.y = ball.m[5] + h.wy * s;
}

async function applyBowlerKit(bw) {
  if (M.bowlerFor === bw) return;
  M.bowlerFor = bw; M.bowler.tints.clear();
  await S.applyKit(M.bowler, 'bowler', M.bowl, bw);
}

// Frames since release (fractional).
const frameNow = () => (M.t - M.ball.rel) * FPS;

// ---- input ----
// side: 'L' or 'R' (the left and right buttons)
export function tap(side) {
  const b = M.ball;
  if (!M.active || M.paused || !b || b.tap != null || b.resolved || M.t < b.rel - 0.2) return;
  const f = frameNow();
  if (f > b.e.BALL_TO_STUMPS) return;
  b.tap = f; b.side = side; b.tapAt = M.t;
  resolve();
}

function resolve() {
  const b = M.ball, e = b.e;
  b.resolved = true;
  const hitSide = e.LEFT_BUTTON.includes('hit') ? 'L' : e.RIGHT_BUTTON.includes('hit') ? 'R' : null;
  if (b.tap == null) {                                 // no shot
    const r = e.NO_BUTTON[0];
    b.batAnim = r.startsWith('body_blow') ? r : null; b.batAt = M.t;
    if (e.BALL_HIT_STUMPS === 'TRUE') return finish({ out: 'bowled' });
    return finish({ runs: 0, note: r.startsWith('body_blow') ? 'Ouch!' : null });
  }
  if (b.side !== hitSide) {                            // wrong button
    b.batAnim = pick(e.INCORRECT_BUTTON); b.batAt = b.tapAt;
    const w = e.WRONG_BUTTON[0];
    if (w === 'out_bowled') return finish({ out: 'bowled' });
    if (w === 'out_lbw') return finish({ out: 'lbw' });
    return finish({ runs: 0 });
  }
  // Right button: timing decides. The window is BALL_WINDOW frames around BALL_SIX, scaled so every
  // pace of ball has the same tiers: dead on is six, then four, then three or two, then one.
  const half = e.BALL_WINDOW / 2, u = Math.abs(b.tap - e.BALL_SIX) / half * 3.5;
  let runs = u < 0.5 ? 6 : u < 1.5 ? 4 : u < 2.5 ? (Math.random() < 0.5 ? 3 : 2) : u <= 3.5 ? 1 : -1;
  b.batAt = b.tapAt;
  if (runs < 0) {                                      // mistimed
    b.batAnim = pick(e.BAD_TIMING);
    if (Math.random() < 0.5) return finish({ out: 'caught', flightOf: b.batAnim, flightRuns: 1 });
    return finish({ runs: 0, note: 'Mistimed' });
  }
  const list = runs >= 4 ? e.LOFTED : e.GROUND;
  b.batAnim = pick(list);
  finish({ runs, flightOf: b.batAnim, flightRuns: runs });
}

function finish(r) {
  const b = M.ball;
  b.out = r.out || null; b.runs = r.runs || 0; b.note = r.note || null;
  if (r.flightRuns) loadFlight(r.flightOf, r.flightRuns);
}
async function loadFlight(anim, runs) {
  const file = RESULT_FILE[runs], g = await A.gaf(`${BALL_DIR}${file}/engine_ball_flights_${file}_${M.ballColour}.gaf`);
  const want = `${anim}_${RESULT_WORD[runs]}`;
  const seq = g.sequences[want] || g.sequences[Object.keys(g.sequences).find(k => k.startsWith(anim))] || Object.values(g.sequences)[0];
  M.ball.flight = { g, seq };
}

// ---- per frame ----
export function update(dt) {
  if (!M.active || M.paused) return;
  M.t += dt;
  const b = M.ball;
  if (!b) return;
  const f = frameNow();
  if (!b.resolved && f > b.e.BALL_TO_STUMPS) resolve();          // never played a shot
  if (b.resolved && !b.scored && f >= b.e.BALL_TO_BAT) score();
  if (b.out === 'bowled' && f >= b.e.BALL_TO_STUMPS) b.broken = true;
  if (b.endAt != null && M.t >= b.endAt && !M.done) {
    b.endAt = null;
    if (inningsDone(M.I) || levelDecided()) end();
    else { M.I.cb = M.overBowler(Math.floor(M.I.balls / 6)); nextBall(); }
  }
}

function score() {
  const b = M.ball, I = M.I, st = M.stats;
  b.scored = true; b.endAt = M.t + BETWEEN;
  if (b.out) {
    addBall(I, { how: { bowled: 'b {b}', lbw: 'lbw b {b}', caught: 'c fielder b {b}' }[b.out] });
    b.text = { bowled: 'OUT! BOWLED', lbw: 'OUT! LBW', caught: 'OUT! CAUGHT' }[b.out];
  } else {
    const cb = I.cb;
    addBall(I, { runs: b.runs }); I.cb = cb;
    b.text = b.runs === 6 ? 'SIX!' : b.runs === 4 ? 'FOUR!' : b.runs ? `${b.runs} RUN${b.runs > 1 ? 'S' : ''}` : (b.note || 'DOT BALL');
  }
  if (b.runs) st.hits++;
  if (b.runs === 4) st.fours++;
  if (b.runs === 6) st.sixes++;
  st.streak4 = b.runs >= 4 ? st.streak4 + 1 : 0; st.best4 = Math.max(st.best4, st.streak4);
  st.streak6 = b.runs === 6 ? st.streak6 + 1 : 0; st.best6 = Math.max(st.best6, st.streak6);
  if (!b.runs) st.dots = (st.dots || 0) + 1;
  M.hooks.scored && M.hooks.scored(M.G);
}

// A chase is over as soon as it is won; a no-dots level as soon as a ball is missed.
function levelDecided() {
  const L = M.level;
  if (L.type === 'no_dots' && M.stats.dots) return true;
    return false;
}

// Stars, from the level's thresholds and unit.
export function stars() {
  const L = M.level, I = M.I, st = M.stats, s = L.stars || {};
  const val = { runs: I.runs, boundaries: st.fours + st.sixes, sixes: st.sixes, hits: st.hits, wickets_remaining: WICKETS - I.wkts,
    balls: I.balls }[s.unit] ?? I.runs;
  const th = [s.one, s.two, s.three].map(Number);
  if (L.type === 'chase') {
    if (I.runs < +L.target) return 0;
    return th.filter(t => I.balls <= t).length;          // fewer balls is better
  }
  return th.filter(t => val >= t).length;
}

function end() {
  M.done = true;
  M.hooks.ended && M.hooks.ended(stars());
}

export function pause() { M.paused = true; }
export function resume() { M.paused = false; }
export function quit() { M.active = false; M.ball = null; }

// ---- drawing ----
export function draw(c, W, H) {
  if (!M.active) return;
  const b = M.ball, f = b ? frameNow() : -1;
  // Bowler: his run-up from the start of the ball, then held at the end.
  if (b) S.pose(M.bowler, b.bowlAnim, M.t - b.start);
  // Batter: idle, then stance from the bowler's cue, then the shot from the tap.
  if (b && b.batAnim && M.t >= b.batAt) S.pose(M.batter, b.batAnim, M.t - b.batAt);
  else if (b && M.t >= b.stance) S.pose(M.batter, 'stance', M.t - b.stance, true);
  else S.pose(M.batter, 'stance_idle', b ? M.t - b.start : M.t, true);
  M.fielders.forEach((fl, i) => S.pose(fl, 'idle', M.t + i * 0.37, true));
  if (M.umpire) S.pose(M.umpire, 'four', 0);

  let ball = null;
  if (b && f >= 0) {
    if (b.flight && f >= b.e.BALL_TO_BAT) {
      const n = Math.floor(f - b.e.BALL_TO_BAT) + b.flight.seq[0];
      if (n <= b.flight.seq[1]) ball = { gaf: b.flight.g, frame: n, front: true };
    } else if (!b.flight || f < b.e.BALL_TO_BAT) {
      const n = Math.floor(f) + b.seq[0];
      if (n <= b.seq[1] && !(b.runs && f >= b.e.BALL_TO_BAT)) ball = { gaf: b.g, frame: n, front: f >= b.e.BALL_TO_BAT };
    }
  }
  S.drawScene(c, W, H, { stadium: M.stadium, batter: M.batter, bowler: M.bowler, umpire: M.umpire, fielders: M.fielders, ball, stumpsBroken: b && b.broken });
  if (b && b.text && b.scored) banner(c, W, H, b.text, M.t - (b.endAt - BETWEEN));
}

function banner(c, W, H, txt, age) {
  if (age > BETWEEN - 0.2) return;
  const k = Math.min(1, age / 0.15), size = Math.round(H * 0.13 * (0.7 + 0.3 * k));
  c.save();
  c.font = `${size}px 'Bowlby One SC', sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.lineJoin = 'round'; c.lineWidth = size * 0.16; c.strokeStyle = '#1a1a1a';
  const out = txt.startsWith('OUT');
  c.strokeText(txt, W / 2, H * 0.36); c.fillStyle = out ? '#ff3b30' : txt.endsWith('!') ? '#ffcf3a' : '#ffffff';
  c.fillText(txt, W / 2, H * 0.36);
  c.restore();
}

// For the scene check page: everyone posed at given times, without a ball.
export function sceneState(t, batAnim, bowlAnim, bowlT) {
  S.pose(M.batter, batAnim, t);
  S.pose(M.bowler, bowlAnim, bowlT);
  M.fielders.forEach(fl => S.pose(fl, 'idle', 0));
  if (M.umpire) S.pose(M.umpire, 'four', 0);
  return { stadium: M.stadium, batter: M.batter, bowler: M.bowler, umpire: M.umpire, fielders: M.fielders };
}
